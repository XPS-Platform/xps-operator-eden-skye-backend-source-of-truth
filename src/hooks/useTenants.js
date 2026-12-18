import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  deletePerson,
  listTenants,
  placeSignIn,
  savePerson,
  saveTenant,
} from "@/lib/server-fns";

export const useTenants = (enabled = true) => {
  const fn = useServerFn(listTenants);
  return useQuery({
    queryKey: ["tenants"],
    queryFn: () => fn(),
    enabled,
  });
};

const useRefresh = () => {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["tenants"] });
    queryClient.invalidateQueries({ queryKey: ["identity"] });
  };
};

export const useSaveTenant = () => {
  const fn = useServerFn(saveTenant);
  const refresh = useRefresh();
  return useMutation({ mutationFn: (data) => fn({ data }), onSuccess: refresh });
};

export const useSavePerson = () => {
  const fn = useServerFn(savePerson);
  const refresh = useRefresh();
  return useMutation({ mutationFn: (data) => fn({ data }), onSuccess: refresh });
};

export const useDeletePerson = () => {
  const fn = useServerFn(deletePerson);
  const refresh = useRefresh();
  return useMutation({ mutationFn: (data) => fn({ data }), onSuccess: refresh });
};

export const usePlaceSignIn = () => {
  const fn = useServerFn(placeSignIn);
  const refresh = useRefresh();
  return useMutation({ mutationFn: (data) => fn({ data }), onSuccess: refresh });
};