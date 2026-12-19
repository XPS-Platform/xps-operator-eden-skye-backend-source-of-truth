// One explicitly approved control-plane profile. Newer records cannot replace policy.
export const APPROVED_PROFILE_ID = "6b252c1ba46ea71edd422df8";
export const APPROVED_PROFILE_OWNER = "6b252b0fa46ea71edd422c2c";
export async function approvedProfile(service) {
  const profile = await service.entities.AgentProfile.get(APPROVED_PROFILE_ID);
  if (profile?.id !== APPROVED_PROFILE_ID || profile.created_by_id !== APPROVED_PROFILE_OWNER) {
    throw new Error("Approved agent profile is unavailable");
  }
  return profile;
}
