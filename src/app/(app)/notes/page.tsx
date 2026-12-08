import { NotesList } from "@/components/notes-workspace";
import { requireAllowedPage } from "@/lib/auth";
export default async function NotesPage(){await requireAllowedPage();return <NotesList/>}
