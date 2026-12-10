import { PRETEST_HIGH_BOUNDARY, PRETEST_LOW_BOUNDARY } from "@/lib/constants";
import { transaction, rows } from "@/lib/db";
import { evaluationQuestions } from "@/lib/evaluation";
import type { EvaluationKind } from "@/lib/assessment-blueprint";

type ExpiredAttempt = Record<string, unknown> & {
  user_id: number;
  jenis: EvaluationKind;
};
type LockedAttempt = Record<string, unknown> & { deadline_pada: string };
type DraftAnswer = Record<string, unknown> & { soal_id: number; jawaban_dipilih: string };
type LockedUser = Record<string, unknown> & { pretest_selesai: number; posttest_selesai: number };

export type EvaluationFinalization = {
  userId: number;
  kind: EvaluationKind;
  correct: number;
  total: number;
  score: number;
};

export type ExpiredEvaluationFinalization = {
  finalized: EvaluationFinalization[];
  failures: Array<{ userId: number; kind: EvaluationKind; message: string }>;
};

const validAnswers = new Set(["a", "b", "c", "d", "e"]);

async function finalizeAttempt(userId: number, kind: EvaluationKind): Promise<EvaluationFinalization | null> {
  const questions = await evaluationQuestions(userId, kind);

  return transaction(async (connection) => {
    const [attempt] = await connection.query<LockedAttempt>(
      "SELECT deadline_pada FROM evaluation_attempts WHERE user_id=? AND jenis=? AND deadline_pada<=CURRENT_TIMESTAMP FOR UPDATE",
      [userId, kind],
    );
    if (!attempt) return null;

    const [user] = await connection.query<LockedUser>("SELECT pretest_selesai,posttest_selesai FROM users WHERE id=? FOR UPDATE", [userId]);
    if (!user || (kind === "pretest" ? user.pretest_selesai : user.posttest_selesai)) return null;

    const drafts = await connection.query<DraftAnswer>(
      "SELECT soal_id,jawaban_dipilih FROM draft_jawaban_evaluasi WHERE user_id=? AND attempt_key=? AND jenis=? AND diperbarui_pada<=?",
      [userId, `assessment-v1:${kind}:user:${userId}`, kind, attempt.deadline_pada],
    );
    const answers = Object.fromEntries(drafts.map((draft) => [String(draft.soal_id), draft.jawaban_dipilih]));
    let correct = 0;

    await connection.execute(
      "DELETE FROM jawaban_siswa js USING soal s WHERE s.id=js.soal_id AND js.user_id=? AND s.jenis=?",
      [userId, kind],
    );
    for (const question of questions) {
      const picked = answers[String(question.id)];
      const valid = validAnswers.has(picked);
      const isCorrect = valid && picked === question.jawaban_benar;
      if (isCorrect) correct++;
      if (valid) {
        await connection.execute(
          "INSERT INTO jawaban_siswa(user_id,soal_id,jawaban_dipilih,benar) VALUES(?,?,?,?)",
          [userId, question.id, picked, isCorrect ? 1 : 0],
        );
      }
    }

    const score = Math.round(correct / questions.length * 100);
    if (kind === "pretest") {
      const group = score < PRETEST_LOW_BOUNDARY ? "rendah" : score <= PRETEST_HIGH_BOUNDARY ? "sedang" : "tinggi";
      await connection.execute("UPDATE users SET kelompok=?,pretest_selesai=1 WHERE id=?", [group, userId]);
    } else {
      await connection.execute("UPDATE users SET posttest_selesai=1 WHERE id=?", [userId]);
    }
    await connection.execute("DELETE FROM draft_jawaban_evaluasi WHERE user_id=? AND attempt_key=? AND jenis=?", [userId, `assessment-v1:${kind}:user:${userId}`, kind]);
    await connection.execute("DELETE FROM evaluation_attempts WHERE user_id=? AND jenis=?", [userId, kind]);

    return { userId, kind, correct, total: questions.length, score };
  });
}

export async function finalizeExpiredEvaluations(userId?: number): Promise<ExpiredEvaluationFinalization> {
  const scope = userId === undefined ? "" : " AND a.user_id=?";
  const attempts = await rows<ExpiredAttempt[]>(
    `SELECT a.user_id,a.jenis FROM evaluation_attempts a JOIN users u ON u.id=a.user_id WHERE a.deadline_pada<=CURRENT_TIMESTAMP${scope} AND ((a.jenis='pretest' AND u.pretest_selesai=0) OR (a.jenis='posttest' AND u.posttest_selesai=0)) ORDER BY a.deadline_pada`,
    userId === undefined ? [] : [userId],
  );
  const finalized: EvaluationFinalization[] = [];
  const failures: ExpiredEvaluationFinalization["failures"] = [];

  for (const attempt of attempts) {
    try {
      const result = await finalizeAttempt(attempt.user_id, attempt.jenis);
      if (result) finalized.push(result);
    } catch (error) {
      failures.push({
        userId: attempt.user_id,
        kind: attempt.jenis,
        message: error instanceof Error ? error.message : "Finalisasi evaluasi gagal.",
      });
    }
  }
  return { finalized, failures };
}
