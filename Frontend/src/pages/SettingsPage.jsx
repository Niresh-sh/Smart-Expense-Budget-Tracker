import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { useAuth } from "../context/useAuth.js";
import { errorInfo } from "../lib/errors.js";
import { Card, Spinner } from "../components/ui.jsx";
import ChangePasswordCard from "../components/settings/ChangePasswordCard.jsx";
import DataCard from "../components/settings/DataCard.jsx";
import DeleteAccountCard from "../components/settings/DeleteAccountCard.jsx";

export default function SettingsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const prefs = useQuery({
    queryKey: ["notifications", "preferences"],
    queryFn: async () => (await api.get("/notifications/preferences")).data.data,
  });
  const update = useMutation({
    mutationFn: (emailNotifications) => api.patch("/notifications/preferences", { emailNotifications }),
    onSuccess: (res) => qc.setQueryData(["notifications", "preferences"], res.data.data),
    onError: (err) => alert(errorInfo(err).message),
  });

  const row = "flex justify-between py-2 text-sm";
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>

      <Card title="Account">
        <div className="divide-y">
          <div className={row}><span className="text-slate-500">Name</span><span>{user.name}</span></div>
          <div className={row}><span className="text-slate-500">Email</span><span>{user.email}</span></div>
          <div className={row}><span className="text-slate-500">Plan</span><span className="capitalize">{user.plan.tier}</span></div>
        </div>
      </Card>

      <Card title="Notifications">
        {prefs.isLoading ? (
          <Spinner />
        ) : (
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="text-sm">
              <span className="block font-medium">Email alerts</span>
              <span className="text-slate-500">Budget warnings and exceeded alerts by email. In-app notifications always stay on.</span>
            </span>
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0"
              checked={prefs.data?.emailNotifications ?? true}
              disabled={update.isPending}
              onChange={(e) => update.mutate(e.target.checked)}
            />
          </label>
        )}
      </Card>

      <ChangePasswordCard />
      <DataCard />
      <DeleteAccountCard />
    </div>
  );
}