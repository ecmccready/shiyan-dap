import { redirect } from "next/navigation";

export default function StartPage() {
  redirect("/workbench#run-your-workload");
}