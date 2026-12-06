"use client";

import { OWNER_WHATSAPP_URL } from "@/lib/owner";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "@/lib/supabase";
import { normalizePhone, phoneToAuthEmail } from "@/lib/phone";
import { PageFooter, PageHeader } from "@/components/PageShell";
import StoreHeader from "@/components/store/StoreHeader";
import PixelSprite from "@/components/store/PixelSprite";
import Turnstile, { TURNSTILE_SITE_KEY, type TurnstileHandle } from "@/components/Turnstile";

type AuthMode = "login" | "register";

function friendlyAuthError(error: unknown, isRegister: boolean) {
  const message = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : String(error ?? "");
  if (/invalid login credentials/i.test(message)) return "Nomor HP atau password salah.";
  if (/phone.*(already|registered|exists)|already.*phone/i.test(message)) return "Nomor HP ini sudah dipakai akun lain.";
  if (/already registered|already exists/i.test(message)) return "Nomor HP ini sudah terdaftar. Silakan login.";
  if (/email not confirmed/i.test(message)) return "Akun belum aktif. Admin perlu mematikan 'Confirm email' di Supabase.";
  if (/password should be at least|weak password/i.test(message)) return "Password minimal 6 karakter.";
  if (/captcha/i.test(message)) return "Verifikasi keamanan gagal atau kedaluwarsa. Tunggu tanda centang di atas tombol, lalu coba lagi.";
  if (/rate limit|too many/i.test(message)) return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  if (/fetch|network/i.test(message)) return "Koneksi bermasalah. Periksa internet lalu coba lagi.";
  return message || (isRegister ? "Akun gagal dibuat. Coba lagi." : "Gagal masuk. Coba lagi.");
}

/** Login / register form. `theme="store"` is the Loca Mart (pixel game) look on /store/login; same Supabase accounts,
 *  same checks and owner approval as the Coffee login on /login — only the presentation differs. */
export default function AuthScreen({ theme = "coffee" }: { theme?: "coffee" | "store" }) {
  const store = theme === "store";
  const [mode, setMode] = useState<AuthMode>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  // Registered (or tried to log in) but not yet approved by the owner: no session is kept, only this popup is shown.
  const [waiting, setWaiting] = useState<"register" | "login" | null>(null);
  // Cloudflare Turnstile (bot check). Supabase rejects sign-up/sign-in without a valid, unused token.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaBroken, setCaptchaBroken] = useState(false);
  const turnstile = useRef<TurnstileHandle>(null);
  const router = useRouter();
  const isRegister = mode === "register";

  // /login?preview=verifikasi (or =belum-aktif) just shows the verification popup, so its text and button can be checked
  // without creating an account. Nothing is sent and no session is touched.
  useEffect(() => {
    const preview = new URLSearchParams(window.location.search).get("preview");
    if (preview === "verifikasi") setWaiting("register");
    else if (preview === "belum-aktif") setWaiting("login");
  }, []);

  // The account only becomes usable once the owner approves it, so drop the session and show the "verify" popup.
  async function holdForApproval(kind: "register" | "login") {
    await getSupabaseClient().auth.signOut();
    setErrorMessage("");
    setWaiting(kind);
  }

  function closeWaiting() {
    setWaiting(null);
    setMode("login");
  }

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMessage("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    const formData = new FormData(event.currentTarget);
    const identifier = String(formData.get("phone") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const name = String(formData.get("name") ?? "").trim();
    const birthDate = String(formData.get("birth_date") ?? "").trim();

    // Old accounts registered with email can still log in with their email address.
    const usesEmail = !isRegister && identifier.includes("@");
    const phone = usesEmail ? null : normalizePhone(identifier);
    if (!usesEmail && !phone) {
      setErrorMessage("Nomor HP belum benar. Contoh: 0812 3456 7890.");
      return;
    }
    if (isRegister) {
      if (!name) {
        setErrorMessage("Nama lengkap wajib diisi.");
        return;
      }
      if (password !== String(formData.get("password-confirmation") ?? "")) {
        setErrorMessage("Konfirmasi password belum sama.");
        return;
      }
    }

    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setErrorMessage(captchaBroken ? "Verifikasi keamanan tidak bisa dimuat. Periksa koneksi, matikan pemblokir iklan untuk situs ini, lalu muat ulang halaman." : "Tunggu sebentar, verifikasi keamanan belum selesai (tanda centang di atas tombol).");
      return;
    }
    const captcha = captchaToken ?? undefined;

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const email = usesEmail ? identifier : phoneToAuthEmail(phone!);
      if (isRegister) {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { captchaToken: captcha, data: { full_name: name, phone, ...(birthDate ? { birth_date: birthDate } : {}) } } });
        if (error) throw error;
        // Supabase returns a user without identities when the address is already registered.
        if (data.user && data.user.identities?.length === 0) throw new Error("User already registered");
        if (!data.session) {
          setErrorMessage("Akun dibuat, tapi belum bisa langsung masuk. Admin perlu mematikan 'Confirm email' di Supabase.");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captcha } });
        if (error) throw error;
      }
      if (isRegister) { await holdForApproval("register"); return; }
      const { data: me } = await supabase.auth.getUser();
      const { data: row } = me.user ? await supabase.from("profiles").select("role, approved").eq("id", me.user.id).maybeSingle() : { data: null };
      if (row && row.role === "member" && row.approved === false) { await holdForApproval("login"); return; }
      // only these pages may ask to be returned to (whitelist, never echo arbitrary URLs)
      // after every login: straight to the profile page (Coffee → /profile, LOCA MART → /store/profile)
      router.push(store ? "/store/profile" : "/profile");
      router.refresh();
    } catch (error) {
      setErrorMessage(friendlyAuthError(error, isRegister));
    } finally {
      setLoading(false);
      // a Turnstile token is single-use: get a fresh one for the next attempt
      if (TURNSTILE_SITE_KEY) turnstile.current?.reset();
    }
  }

  return (
    <main className={`page-shell auth-page${store ? " store-pixel auth-store" : ""}`}>
      {store ? <StoreHeader /> : <PageHeader />}
      {store && <span className="px-stars auth-store-stars" aria-hidden="true" />}

      <section className="auth-layout" aria-labelledby="auth-title">
        {store ? (
          <div className="auth-intro page-heading">
            <span className="eyebrow"><PixelSprite name="cursor" className="px-blink" /> LOCA MART / PLAYER LOGIN</span>
            <h1 id="auth-title">Siap<br /><em>main?</em></h1>
            <p>Satu akun untuk Coffee Loca &amp; Loca Mart: pesan barang, titip cari kartu, dan ikut event.</p>
            <div className="auth-store-loot" aria-hidden="true">
              <PixelSprite name="coin" className="auth-loot-coin auth-loot-coin-1" />
              <PixelSprite name="coin" className="auth-loot-coin auth-loot-coin-2" />
              <PixelSprite name="cardFire" className="auth-loot-card auth-loot-card-1" />
              <PixelSprite name="cardWater" className="auth-loot-card auth-loot-card-2" />
              <PixelSprite name="chest" className="auth-loot-chest" />
              <PixelSprite name="bean" className="auth-loot-bean" />
            </div>
          </div>
        ) : (
          <div className="auth-intro page-heading">
            <span className="eyebrow"><i /> COFFEE LOCA / AREA MEMBER</span>
            <h1 id="auth-title"><em>Apa nih yg baru ?</em></h1>
            <p>Masuk untuk claim promo, hadiah menarik & update aktifitas mingguan LOCA</p>
            <div className="auth-art" aria-hidden="true">
              <div className="auth-art-ring auth-art-ring-one" />
              <div className="auth-art-ring auth-art-ring-two" />
              <img src="/white-coffee-bean.png" alt="" />
            </div>
          </div>
        )}

        <div className="auth-card card">
          <div className="card-topline"><span>{store ? "INSERT COIN · 1 AKUN UNTUK COFFEE & MART" : "MEMBER ACCESS"}</span></div>
          {(<>
          <div className="auth-tabs" role="tablist" aria-label="Akses akun">
            <button id="auth-tab-login" type="button" className={mode === "login" ? "is-active" : ""} role="tab" aria-selected={mode === "login"} aria-controls="auth-panel" onClick={() => switchMode("login")}>LOGIN</button>
            <button id="auth-tab-register" type="button" className={mode === "register" ? "is-active" : ""} role="tab" aria-selected={mode === "register"} aria-controls="auth-panel" onClick={() => switchMode("register")}>REGISTER</button>
          </div>
          <div id="auth-panel" role="tabpanel" aria-labelledby={`auth-tab-${mode}`}>
            <div className="auth-card-heading" key={mode}>
              <span className="auth-kicker">{store ? (isRegister ? "NEW GAME" : "CONTINUE?") : isRegister ? "AYO" : "SELAMAT DATANG KEMBALI"}</span>
              <h2>{store ? (isRegister ? "Player baru." : "Lanjut main.") : isRegister ? "Mulai dari sini." : "Ngopi lagi di LOCA."}</h2>
              <p>{store ? (isRegister ? "Akunnya sama dengan member Coffee Loca, jadi cukup daftar sekali." : "Pakai akun Loca yang sama dengan member Coffee.") : isRegister ? "Buat akun untuk tau lebih lanjut." : "Login untuk claim vouchers dan hadia menarik"}</p>
            </div>

            <form className="auth-form" onSubmit={handleSubmit}>
              {isRegister && <label className="field"><span>NAMA LENGKAP</span><input name="name" type="text" placeholder="Nama kamu" autoComplete="name" required /></label>}
              <label className="field">
                <span>NOMOR HP</span>
                <input name="phone" type={isRegister ? "tel" : "text"} inputMode={isRegister ? "tel" : "text"} placeholder="0812 3456 7890" autoComplete={isRegister ? "tel" : "username"} required />
                <small className="field-hint">{isRegister ? "Pakai nomor WhatsApp aktif. Nomor ini jadi ID login kamu." : "Akun lama dengan email? Ketik email di sini."}</small>
              </label>
              <label className="field"><span>PASSWORD</span><div className="auth-password"><input name="password" type={showPassword ? "text" : "password"} placeholder="Minimal 6 karakter" autoComplete={isRegister ? "new-password" : "current-password"} minLength={6} required /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-pressed={showPassword}>{showPassword ? "SEMBUNYIKAN" : "LIHAT"}</button></div></label>
              {isRegister && <label className="field"><span>TANGGAL LAHIR <em className="field-optional">OPSIONAL</em></span><input name="birth_date" type="date" max={new Date().toISOString().slice(0, 10)} autoComplete="bday" /><small className="field-hint">🎂 Isi tanggal lahirmu, ada voucher spesial untuk merayakan ulang tahun kamu.</small></label>}
              {isRegister && <label className="field"><span>KONFIRMASI PASSWORD</span><input name="password-confirmation" type={showPassword ? "text" : "password"} placeholder="Ulangi password" autoComplete="new-password" minLength={6} required /></label>}
              {!isRegister && <div className="auth-form-meta"><span className="auth-forgot">Lupa password? <b>Minta bantuan kasir Coffee Loca.</b></span></div>}
              <Turnstile ref={turnstile} theme="light" className="auth-captcha" onToken={(token) => { setCaptchaToken(token); if (token) setCaptchaBroken(false); }} onError={() => setCaptchaBroken(true)} />
              <button className="btn-primary" type="submit" disabled={loading}><span>{loading ? "MENGHUBUNGKAN..." : isRegister ? (store ? "BUAT PLAYER" : "BUAT AKUN") : store ? "▶ START" : "MASUK KE LOCA"}</span><span className="arrow-icon" aria-hidden="true" /></button>
              {errorMessage && <p className="notice notice-error" role="alert">{errorMessage}</p>}
            </form>
          </div>
          <p className="auth-switch">{isRegister ? "Sudah punya akun?" : "Belum punya akun?"} <button type="button" onClick={() => switchMode(isRegister ? "login" : "register")}>{isRegister ? "Login" : "Daftar sekarang"} <span className="arrow-icon" aria-hidden="true" /></button></p>
          </>)}
        </div>
      </section>
      {waiting && (
        <div className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="verify-title" onClick={closeWaiting}>
          <div className="auth-modal-card" onClick={(event) => event.stopPropagation()}>
            <button className="auth-modal-close" type="button" onClick={closeWaiting} aria-label="Tutup">×</button>
            <span className="auth-kicker">{waiting === "register" ? "AKUN BERHASIL DIDAFTARKAN" : "AKUN BELUM AKTIF"}</span>
            <h2 id="verify-title">Verifikasi akun kamu.</h2>
            <p>Silahkan verifikasi akun kamu - click link di bawah untuk chat ke admin di whatsapp. Akun kamu akan aktif kurang lebih 15 menit dari verifikasi.</p>
            <a className="btn-primary" href={OWNER_WHATSAPP_URL} target="_blank" rel="noopener noreferrer"><span>KONFIRMASI ADMIN DI WHATSAPP</span><span className="arrow-icon" aria-hidden="true" /></a>
            <button type="button" className="auth-link" onClick={closeWaiting}>KEMBALI KE LOGIN</button>
          </div>
        </div>
      )}
      <PageFooter items={store ? ["LOCA MART · MEDAN", "1 AKUN UNTUK COFFEE & MART", "© 2026"] : ["COFFEE LOCA · MEDAN", "EST. WITH CARE", "© 2026"]} />
    </main>
  );
}
