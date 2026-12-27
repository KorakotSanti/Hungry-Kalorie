import { redirect } from "next/navigation";

// Scanning now lives on the Add page. Kept so old links and bookmarks still work.
export default function Scan() {
  redirect("/add?mode=scan");
}
