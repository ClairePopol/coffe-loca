"use client";

import { useRef, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import PhotoCropper from "@/components/PhotoCropper";
import { useConfirm } from "@/components/ConfirmDialog";

const BUCKET = "avatars";
const MAX_SOURCE_BYTES = 15 * 1024 * 1024;

/** Profile picture with a pencil: pick a photo (or re-adjust the current one) in PhotoCropper → 400×400 WebP in the
 *  "avatars" bucket under the member's public player tag → set_my_avatar() (supabase/avatars.sql). The old file is
 *  removed, and user_metadata.avatar_url is updated so the headers show it right away. Used on /profile and /store/profile. */
export default function AvatarEditor({ avatarUrl, initials, className, onChange }: { avatarUrl: string | null; initials: string; className: string; onChange: (url: string | null) => void }) {
  const [source, setSource] = useState<Blob | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirm, confirmDialog] = useConfirm();

  const ownPath = (url: string | null) => {
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    return url && url.includes(marker) ? decodeURIComponent(url.split(marker)[1].split("?")[0]) : null;
  };

  async function save(blob: Blob | null) {
    setBusy(true); setError("");
    try {
      const supabase = getSupabaseClient();
      let url: string | null = null;
      if (blob) {
        const { data: tag, error: tagError } = await supabase.rpc("my_player_tag");
        if (tagError || !tag) throw tagError ?? new Error("Profil tidak ditemukan");
        const path = `${tag}/${crypto.randomUUID()}.webp`;
        const { error: upError } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
        if (upError) throw upError;
        url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      }
      const { error: setError_ } = await supabase.rpc("set_my_avatar", { p_url: url });
      if (setError_) throw setError_;
      const old = ownPath(avatarUrl);
      if (old) await supabase.storage.from(BUCKET).remove([old]);
      await supabase.auth.updateUser({ data: { avatar_url: url } });
      onChange(url);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Foto profil gagal disimpan.");
    }
    setBusy(false);
  }

  async function recrop() {
    setMenuOpen(false);
    if (!avatarUrl) return;
    try {
      const response = await fetch(avatarUrl, { mode: "cors" });
      setSource(await response.blob());
    } catch {
      setError("Foto lama tidak bisa dimuat. Pilih foto baru saja.");
    }
  }

  async function remove() {
    setMenuOpen(false);
    const ok = await confirm({ title: "Hapus foto profil?", message: "Profilmu kembali memakai inisial nama.", confirmLabel: "HAPUS", cancelLabel: "BATAL", tone: "danger" });
    if (ok) await save(null);
  }

  return (
    <span className="avatar-editor">
      <span className={className}>{avatarUrl ? <img src={avatarUrl} alt="" /> : initials}</span>
      <button type="button" className="avatar-edit-btn" disabled={busy} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Ganti foto profil" onClick={() => (avatarUrl ? setMenuOpen((v) => !v) : inputRef.current?.click())}>
        {busy ? "…" : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" /></svg>}
      </button>
      {menuOpen && (
        <span className="avatar-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); inputRef.current?.click(); }}>Ganti foto</button>
          <button type="button" role="menuitem" onClick={recrop}>Atur ulang foto</button>
          <button type="button" role="menuitem" className="is-danger" onClick={remove}>Hapus foto</button>
        </span>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (!file.type.startsWith("image/")) { setError("File harus berupa gambar."); return; }
          if (file.size > MAX_SOURCE_BYTES) { setError("Foto terlalu besar (maks 15 MB)."); return; }
          setError(""); setSource(file);
        }}
      />
      {error && <span className="avatar-error" role="alert">{error}</span>}
      {source && (
        <PhotoCropper file={source} aspect={1} outWidth={400} title="Atur foto profil" kicker="FOTO PROFIL" onCancel={() => setSource(null)} onDone={(blob) => { setSource(null); save(blob); }} />
      )}
      {confirmDialog}
    </span>
  );
}
