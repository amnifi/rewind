import { redirect } from "next/navigation";

// Proxy routes "/" by session; this only runs if proxy is skipped.
export default function Home() {
  redirect("/app");
}
