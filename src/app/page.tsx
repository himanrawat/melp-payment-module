import { redirect } from "next/navigation";

export default function Home() {
	redirect("/payment?plan=plus&billing=yearly");
}
