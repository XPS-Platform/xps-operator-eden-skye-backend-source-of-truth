import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { resolveIdentity } from "@/lib/server-fns";

export const useIdentity = () => {
  const fn = useServerFn(resolveIdentity);
  return useQuery({
    queryKey: ["identity"],
    queryFn: () => fn(),
    staleTime: 60 * 1000,
  });
};