import { handleAdmin } from "../admin-handler.mjs";

export default function login(request, response) {
  return handleAdmin(request, response, true);
}
