import { redirect } from "next/navigation";

// Bulk Calling opens on its overview (a page of its own, so the menu marks only the page that is open)
export default function BulkCallingPage() {
  redirect("/calling/bulk/overview");
}
