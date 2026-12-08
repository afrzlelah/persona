import { RelearnSession } from "@/components/notes-workspace";
import { requireAllowedPage } from "@/lib/auth";
export default async function RelearnPage(){await requireAllowedPage();return <RelearnSession/>}
