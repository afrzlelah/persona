import { NoteEditor } from "@/components/notes-workspace";
import { requireAllowedPage } from "@/lib/auth";
export default async function EditNotePage({params}:{params:Promise<{id:string}>}){await requireAllowedPage();const {id}=await params;return <NoteEditor noteId={id}/>}
