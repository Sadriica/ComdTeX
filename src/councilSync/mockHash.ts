/** The mock's stand-in for the server's content hash (the real one is sha256). */
import { hashText } from "./noteFile"
export const fileHashOfContent = (content: string) => `mock:${hashText(content)}`
