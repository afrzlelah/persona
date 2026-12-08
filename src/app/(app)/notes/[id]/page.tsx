import { NoteDetail } from "@/components/notes-workspace";
import { requireAllowedPage } from "@/lib/auth";
export default async function NotePage({params}:{params:Promise<{id:string}>}){await requireAllowedPage();const {id}=await params;return <NoteDetail noteId={id}/>}
