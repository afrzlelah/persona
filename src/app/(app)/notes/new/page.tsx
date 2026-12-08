import { NoteEditor } from "@/components/notes-workspace";
import { requireAllowedPage } from "@/lib/auth";
export default async function NewNotePage(){await requireAllowedPage();return <NoteEditor/>}
