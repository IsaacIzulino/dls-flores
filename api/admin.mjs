import { handleAdmin } from "../admin-handler.mjs";

export default function admin(request, response) {
  return handleAdmin(request, response, false);
}
