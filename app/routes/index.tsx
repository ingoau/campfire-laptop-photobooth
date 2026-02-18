import { redirect } from "react-router";

export function loader() {
  return redirect("https://campfire.hackclub.com");
}

export default function Index() {
  return null;
}
