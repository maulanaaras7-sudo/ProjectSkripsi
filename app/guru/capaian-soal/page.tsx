import Link from "next/link";
import { MathText } from "@/components/MathText";
import { requireUser } from "@/lib/auth";
import { rows } from "@/lib/db";

interface QuestionResult extends Record<string, unknown> { id: number; pertanyaan: string; total_jawab: number; total_benar: number }

export default async function QuestionAchievementPage() {
  await requireUser("guru");
  const questions = await rows<QuestionResult[]>("SELECT s.id,s.pertanyaan,COUNT(js.id)::int total_jawab,COALESCE(SUM(js.benar),0)::int total_benar FROM soal s JOIN jawaban_siswa js ON js.soal_id=s.id GROUP BY s.id HAVING COUNT(js.id)>0 ORDER BY AVG(js.benar),s.id");

  return <><section className="dashboard-welcome"><div><span className="eyebrow">Laporan pembelajaran</span><h1>Semua capaian per soal</h1><p>Lihat ketepatan jawaban siswa pada seluruh soal yang sudah dikerjakan.</p></div><Link className="btn-ghost" href="/dashboard/guru">Kembali ke dashboard</Link></section><section className="panel"><div className="table-wrap"><table className="data-table"><thead><tr><th>No.</th><th>Soal</th><th>Dikerjakan</th><th>Benar</th><th>Tingkat ketepatan</th></tr></thead><tbody>{questions.length ? questions.map((question, index) => <tr key={question.id}><td>{index + 1}</td><td><MathText>{question.pertanyaan}</MathText></td><td>{question.total_jawab}</td><td>{question.total_benar}</td><td>{Math.round(question.total_benar / question.total_jawab * 100)}%</td></tr>) : <tr><td colSpan={5}>Belum ada soal yang dikerjakan.</td></tr>}</tbody></table></div></section></>;
}
