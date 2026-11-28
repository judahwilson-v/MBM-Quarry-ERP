"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { bootstrapFirstRunIdentity, getBootstrapStatus } from "@/app/actions/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldCheck, Lock } from "lucide-react";

export default function SetupWizard() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);
  const [alreadyEnrolled, setAlreadyEnrolled] = useState(false);
  const [hasBootTokenEnv, setHasBootTokenEnv] = useState(false);
  const [desktopElectronAvailable, setDesktopElectronAvailable] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Step 1: Quarry Profile & Site
  const [quarryName, setQuarryName] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [quarrySiteId, setQuarrySiteId] = useState("palakkad-main");
  const [adminPin, setAdminPin] = useState("");
  const [deletePin, setDeletePin] = useState("");

  // Step 2: Owner & Employee Accounts (R5-08)
  const [judahName, setJudahName] = useState("JUDAH");
  const [judahPin, setJudahPin] = useState("");
  const [judahUid, setJudahUid] = useState("");
  const [vijaiPin, setVijaiPin] = useState("");
  const [vijaiUid, setVijaiUid] = useState("");
  const [ajaiPin, setAjaiPin] = useState("");
  const [ajaiUid, setAjaiUid] = useState("");
  const [emp1Pin, setEmp1Pin] = useState("");
  const [emp2Pin, setEmp2Pin] = useState("");

  // Step 3: Windows DPAPI Cloud Sync Credentials (P2.6)
  const [configureSyncNow, setConfigureSyncNow] = useState(false);
  const [supabaseUrl, setSupabaseUrl] = useState("https://slgkzhchczgvfhryejqu.supabase.co");
  const [supabaseAnonKey, setSupabaseAnonKey] = useState("");
  const [syncUsername, setSyncUsername] = useState("");
  const [syncPassword, setSyncPassword] = useState("");
  const [syncUserId, setSyncUserId] = useState("");
  const [manualBootToken, setManualBootToken] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const st = await getBootstrapStatus();
        if (!active) return;
        setAlreadyEnrolled(st.enrolled);
        setHasBootTokenEnv(st.hasBootTokenConfigured);
        if (typeof window !== "undefined" && typeof window.electron?.saveSyncCredentials === "function") {
          setDesktopElectronAvailable(true);
        }
      } finally {
        if (active) setStatusLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");

    if (!quarryName.trim()) {
      setError("Company / Quarry Name is required.");
      return;
    }

    setLoading(true);
    try {
      let bootToken = manualBootToken.trim() || null;
      if (!bootToken && typeof window !== "undefined" && window.electron?.getSetupBootToken) {
        const tokenRes = await window.electron.getSetupBootToken();
        if (tokenRes?.ok && tokenRes.token) {
          bootToken = tokenRes.token;
        }
      }

      if (configureSyncNow) {
        if (!window.electron?.saveSyncCredentials) {
          setError("DPAPI credential storage requires running inside the MBM Desktop Electron shell.");
          setLoading(false);
          return;
        }
        const dpapiRes = await window.electron.saveSyncCredentials({
          bootToken,
          credentials: {
            NEXT_PUBLIC_SUPABASE_URL: supabaseUrl.trim(),
            NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseAnonKey.trim(),
            MBM_SYNC_USERNAME: syncUsername.trim(),
            MBM_SYNC_PASSWORD: syncPassword,
            MBM_SYNC_USER_ID: syncUserId.trim(),
          },
        });
        if (!dpapiRes?.success) {
          setError(dpapiRes?.message || "Failed to encrypt sync credentials into Windows DPAPI storage.");
          setLoading(false);
          return;
        }
      }

      const additionalOwners = [];
      if (vijaiPin.trim() || vijaiUid.trim()) {
        additionalOwners.push({
          name: "VIJAI",
          ...(vijaiPin.trim() ? { pin: vijaiPin.trim() } : {}),
          supabaseUid: vijaiUid.trim() || undefined,
        });
      }
      if (ajaiPin.trim() || ajaiUid.trim()) {
        additionalOwners.push({
          name: "AJAI",
          ...(ajaiPin.trim() ? { pin: ajaiPin.trim() } : {}),
          supabaseUid: ajaiUid.trim() || undefined,
        });
      }

      const workers = [];
      if (emp1Pin.trim()) {
        workers.push({ name: "EMP1", pin: emp1Pin.trim() });
      }
      if (emp2Pin.trim()) {
        workers.push({ name: "EMP2", pin: emp2Pin.trim() });
      }

      const res = await bootstrapFirstRunIdentity({
        bootToken,
        quarryName: quarryName.trim(),
        gstNumber: gstNumber.trim(),
        quarrySiteId: quarrySiteId.trim() || "palakkad-main",
        adminPin: adminPin.trim(),
        deletePin: deletePin.trim(),
        controlPrincipal: {
          name: judahName.trim() || "JUDAH",
          pin: judahPin.trim(),
          supabaseUid: judahUid.trim() || undefined,
        },
        additionalOwners,
        workers,
      });

      if (!res.success) {
        setError(res.message || "Setup could not be completed.");
        setLoading(false);
        return;
      }

      if (configureSyncNow && window.electron?.relaunchApp) {
        setNotice("Setup complete and cloud sync encrypted. Restarting application...");
        await window.electron.relaunchApp();
        return;
      }

      router.push("/");
    } catch (err: any) {
      setError(err?.message || "Setup failed unexpectedly.");
      setLoading(false);
    }
  }

  if (statusLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 text-sm text-muted-foreground">
        Checking commissioning status...
      </div>
    );
  }

  if (alreadyEnrolled) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex flex-col justify-center items-center p-4">
        <Card className="w-full max-w-md shadow-lg">
          <CardHeader className="text-center">
            <div className="mx-auto bg-emerald-100 w-14 h-14 rounded-full flex items-center justify-center mb-2">
              <Lock className="w-7 h-7 text-emerald-700" />
            </div>
            <CardTitle>Installation Already Commissioned</CardTitle>
            <CardDescription>
              Initial owner & worker enrollment has already been sealed. Ask an enrolled owner to log in on the home screen.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button className="w-full" onClick={() => router.push("/")}>Return to Application</Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex flex-col justify-center items-center p-4">
      <Card className="w-full max-w-2xl shadow-lg border-primary/20">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto bg-primary/10 w-14 h-14 rounded-full flex items-center justify-center mb-1">
            <ShieldCheck className="w-7 h-7 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold">MBM Quarry ERP — Production Commissioning</CardTitle>
          <CardDescription>
            Initialize quarry identity, owner control principals, operator accounts (R5-08), and encrypted cloud sync (P2.6).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form id="setup-form" onSubmit={handleSubmit} className="space-y-6">
            {error && <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
            {notice && <div className="rounded-md border border-emerald-400 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">1. Quarry Profile & Owner PINs</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="quarryName">Company / Quarry Name *</Label>
                  <Input id="quarryName" value={quarryName} onChange={(e) => setQuarryName(e.target.value)} placeholder="MBM Stone Crushers Palakkad" required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="gstNumber">GSTIN (Optional)</Label>
                  <Input id="gstNumber" value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} placeholder="32XXXXX..." />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="quarrySiteId">Quarry Site Lock (R5-09)</Label>
                  <Input id="quarrySiteId" value={quarrySiteId} onChange={(e) => setQuarrySiteId(e.target.value)} required />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="adminPin">Owner Edit PIN *</Label>
                    <Input id="adminPin" type="password" value={adminPin} onChange={(e) => setAdminPin(e.target.value)} placeholder="Min 4 digits" required />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="deletePin">Owner Delete PIN *</Label>
                    <Input id="deletePin" type="password" value={deletePin} onChange={(e) => setDeletePin(e.target.value)} placeholder="Min 4 digits" required />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t pt-4">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">2. Owner & Operator Accounts (R5-08)</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="judahName">Primary Owner Name *</Label>
                  <Input id="judahName" value={judahName} onChange={(e) => setJudahName(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="judahPin">Primary Owner PIN *</Label>
                  <Input id="judahPin" type="password" value={judahPin} onChange={(e) => setJudahPin(e.target.value)} placeholder="Min 4 digits" required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="judahUid">JUDAH Supabase UID (Opt.)</Label>
                  <Input id="judahUid" value={judahUid} onChange={(e) => setJudahUid(e.target.value)} placeholder="Dashboard Auth UID" />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="vijaiPin">VIJAI Owner PIN</Label>
                    <Input id="vijaiPin" type="password" value={vijaiPin} onChange={(e) => setVijaiPin(e.target.value)} placeholder="Optional if unused" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="vijaiUid">VIJAI UID (Opt.)</Label>
                    <Input id="vijaiUid" value={vijaiUid} onChange={(e) => setVijaiUid(e.target.value)} placeholder="Dashboard UID" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="ajaiPin">AJAI Owner PIN</Label>
                    <Input id="ajaiPin" type="password" value={ajaiPin} onChange={(e) => setAjaiPin(e.target.value)} placeholder="Optional if unused" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ajaiUid">AJAI UID (Opt.)</Label>
                    <Input id="ajaiUid" value={ajaiUid} onChange={(e) => setAjaiUid(e.target.value)} placeholder="Dashboard UID" />
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="emp1Pin">EMP1 Operator PIN *</Label>
                  <Input id="emp1Pin" type="password" value={emp1Pin} onChange={(e) => setEmp1Pin(e.target.value)} placeholder="Min 4 digits" required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="emp2Pin">EMP2 Backup Operator PIN</Label>
                  <Input id="emp2Pin" type="password" value={emp2Pin} onChange={(e) => setEmp2Pin(e.target.value)} placeholder="Optional" />
                </div>
              </div>
            </div>

            {hasBootTokenEnv && !desktopElectronAvailable && (
              <div className="space-y-1 border-t pt-4">
                <Label htmlFor="manualBootToken">Setup Bootstrap Token</Label>
                <Input id="manualBootToken" type="password" value={manualBootToken} onChange={(e) => setManualBootToken(e.target.value)} placeholder="One-time commissioning token" required />
              </div>
            )}

            <div className="space-y-3 border-t pt-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">3. Cloud Sync Credentials (Windows DPAPI)</h2>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input type="checkbox" checked={configureSyncNow} onChange={(e) => setConfigureSyncNow(e.target.checked)} />
                  Encrypt sync credentials now
                </label>
              </div>
              {configureSyncNow && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="supabaseUrl">Supabase Project URL</Label>
                    <Input id="supabaseUrl" value={supabaseUrl} onChange={(e) => setSupabaseUrl(e.target.value)} required={configureSyncNow} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="supabaseAnonKey">Supabase Anon/Publishable Key</Label>
                    <Input id="supabaseAnonKey" type="password" value={supabaseAnonKey} onChange={(e) => setSupabaseAnonKey(e.target.value)} required={configureSyncNow} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="syncUsername">Sync Account Email (MBM_SYNC_USERNAME)</Label>
                    <Input id="syncUsername" value={syncUsername} onChange={(e) => setSyncUsername(e.target.value)} required={configureSyncNow} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="syncPassword">Sync Account Password (MBM_SYNC_PASSWORD)</Label>
                    <Input id="syncPassword" type="password" value={syncPassword} onChange={(e) => setSyncPassword(e.target.value)} required={configureSyncNow} />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <Label htmlFor="syncUserId">Sync Auth User UUID (MBM_SYNC_USER_ID)</Label>
                    <Input id="syncUserId" value={syncUserId} onChange={(e) => setSyncUserId(e.target.value)} required={configureSyncNow} />
                  </div>
                </div>
              )}
            </div>
          </form>
        </CardContent>
        <CardFooter>
          <Button type="submit" form="setup-form" className="w-full" disabled={loading || !quarryName.trim()}>
            {loading ? "Commissioning Installation..." : "Seal & Complete Production Setup"}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
