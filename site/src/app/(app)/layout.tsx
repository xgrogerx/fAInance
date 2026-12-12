import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Footer } from "@/components/Footer";
import { Sidebar } from "@/components/Sidebar";
import { DEMO } from "@/lib/demo";
import { StoreProvider } from "@/lib/store";

export const dynamic = "force-dynamic";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4000";

/** Все страницы приложения доступны только после входа: спрашиваем у backend, кто вошёл */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!DEMO) {
    const cookie = (await cookies()).toString();
    const me = await fetch(`${BACKEND_URL}/api/auth/me`, { headers: { cookie }, cache: "no-store" }).catch(() => null);
    if (!me?.ok) redirect("/login");
  }
  return (
    <StoreProvider>
      <div className="shell">
        <Sidebar />
        <main className="main" id="top">{children}<Footer /></main>
      </div>
    </StoreProvider>
  );
}
