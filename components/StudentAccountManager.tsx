"use client";

import { useState } from "react";

export interface ManagedStudent extends Record<string, unknown> {
  id: number;
  nama: string;
  email: string;
  total_jawaban: number;
}

export function StudentAccountManager({ initialStudents }: { initialStudents: ManagedStudent[] }) {
  const [students, setStudents] = useState(initialStudents);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [resetting, setResetting] = useState<number | null>(null);
  const [passwords, setPasswords] = useState<Record<number, string>>({});
  const [showPasswords, setShowPasswords] = useState<Record<number, boolean>>({});

  async function resetPassword(student: ManagedStudent) {
    const password = passwords[student.id] ?? "";
    if (password.length < 6) {
      setError(true);
      setMessage("Kata sandi baru minimal 6 karakter.");
      return;
    }
    if (!window.confirm(`Reset kata sandi untuk ${student.nama}? Data belajar dan nilai tidak akan berubah.`)) return;

    setResetting(student.id);
    setMessage("");
    const response = await fetch(`/api/admin/students/${student.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = await response.json().catch(() => ({}));
    setResetting(null);
    setError(!response.ok);
    setMessage(response.ok ? `Kata sandi ${student.nama} berhasil direset. Data belajar tidak berubah.` : data.error ?? "Kata sandi siswa gagal direset.");
    if (response.ok) setPasswords((current) => ({ ...current, [student.id]: "" }));
  }

  async function remove(student: ManagedStudent) {
    const confirmed = window.confirm(`Hapus akun ${student.nama} (${student.email})? Semua jawaban dan progres siswa ini akan dihapus permanen.`);
    if (!confirmed) return;
    setDeleting(student.id);
    setMessage("");
    const response = await fetch(`/api/admin/students/${student.id}`, { method: "DELETE" });
    const data = await response.json().catch(() => ({}));
    setDeleting(null);
    setError(!response.ok);
    setMessage(response.ok ? `Akun ${student.nama} berhasil dihapus.` : data.error ?? "Akun siswa gagal dihapus.");
    if (response.ok) setStudents((current) => current.filter((item) => item.id !== student.id));
  }

  return <section className="panel dashboard-section">
    <div className="panel-head"><span>Kelola akun siswa</span></div>
    <p className="field-help">Reset kata sandi hanya mengubah akses masuk; jawaban, progres, sesi latihan, dan nilai siswa tetap tersimpan. Penghapusan akun bersifat permanen.</p>
    {message && <div className={`alert${error ? " alert-danger" : ""}`} role="status">{message}</div>}
    <div className="table-wrap"><table className="data-table">
      <thead><tr><th>Nama</th><th>Email</th><th>Jawaban tersimpan</th><th>Reset kata sandi</th><th>Aksi</th></tr></thead>
      <tbody>{students.length ? students.map((student) => <tr key={student.id}>
        <td><strong>{student.nama}</strong></td><td>{student.email}</td><td>{student.total_jawaban}</td>
        <td><div className="student-password-reset"><input aria-label={`Kata sandi baru untuk ${student.nama}`} value={passwords[student.id] ?? ""} onChange={(event) => setPasswords((current) => ({ ...current, [student.id]: event.target.value }))} placeholder="Minimal 6 karakter" type={showPasswords[student.id] ? "text" : "password"} minLength={6} /><label className="password-visibility"><input checked={Boolean(showPasswords[student.id])} onChange={(event) => setShowPasswords((current) => ({ ...current, [student.id]: event.target.checked }))} type="checkbox" /> Tampilkan</label><button className="btn-small" disabled={resetting === student.id} onClick={() => void resetPassword(student)} type="button">{resetting === student.id ? "Mereset…" : "Reset"}</button></div></td>
        <td><button className="danger-button" disabled={deleting === student.id} onClick={() => void remove(student)} type="button">{deleting === student.id ? "Menghapus…" : "Hapus akun"}</button></td>
      </tr>) : <tr><td colSpan={5}>Belum ada akun siswa.</td></tr>}</tbody>
    </table></div>
  </section>;
}
