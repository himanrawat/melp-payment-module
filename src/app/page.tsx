import { redirect } from "next/navigation";

export default function Home() {
	redirect("/checkout?plan=plus&billing=yearly");
}
