// Who may send a text or place a call as Eden: the owners, her own service
// identity, and any app admin. Everyone else is refused at the route.
const OWNERS = new Set([
  "carblade@aol.com",
  "acidman100@gmail.com",
  "jeremy@strategicmindsai.com",
  "j.xpsxpress@gmail.com",
  "eden@strategicmindsai.com",
]);

export function maySendAsEden(user) {
  if (!user) return false;
  if (user.role === "admin") return true;
  return OWNERS.has(String(user.email ?? "").toLowerCase().trim());
}