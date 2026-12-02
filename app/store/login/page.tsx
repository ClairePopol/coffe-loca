import type { Metadata } from "next";
import AuthScreen from "@/components/AuthScreen";

export const metadata: Metadata = {
  title: "LOGIN — Loca Mart",
  description: "Masuk atau daftar untuk belanja di Loca Mart. Satu akun untuk Coffee Loca dan Loca Mart.",
  robots: { index: false },
};

export default function StoreLoginPage() {
  return <AuthScreen theme="store" />;
}
