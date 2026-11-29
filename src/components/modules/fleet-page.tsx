"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Wrench, Calendar, Clock, Truck, Download, Pencil, Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { exportToExcel } from "@/lib/export";
import {
  getFleetOverview,
  getMaintenanceHistory,
  getMaintenanceSchedules,
  saveMaintenanceRecord,
  deleteMaintenanceRecord,
  saveMaintenanceSchedule,
  deleteMaintenanceSchedule,
} from "@/app/actions/fleet";
import { getSessionToken } from "@/lib/session-client";

type VehicleOverview = {
  id: string;
  vehicleNumber: string;
  vehicleType: string | null;
  engineHours: number;
  tripCount: number;
  lastServiceDate: Date | string | null;
  lastServiceType: string | null;
  nextScheduleDue: Date | string | null;
  nextScheduleDueHours?: number | null;
  nextScheduleType: string | null;
  dueStatus?: "overdue" | "due_soon" | "ok" | "none";
  totalMaintenanceCost: number;
  totalFuelCost?: number;
  totalFuelLitres?: number;
};

type MaintenanceHistoryRow = {
  id: string;
  vehicleId: string;
  date: Date | string;
  engineHours: number;
  serviceType: string;
  description: string | null;
  cost: number;
  vehicle: { vehicleNumber: string };
};

type MaintenanceScheduleRow = {
  id: string;
  vehicleId: string;
  serviceType: string;
  intervalHours: number | null;
  intervalDays: number | null;
  nextDueHours: number | null;
  nextDueDate: Date | string | null;
  currentEngineHours?: number;
  hoursRemaining?: number | null;
  daysRemaining?: number | null;
  status?: "overdue" | "due_soon" | "ok";
  vehicle: { vehicleNumber: string };
};

export function FleetPage() {
  const [activeTab, setActiveTab] = useState<"overview" | "schedules" | "log" | "history">("overview");
  const [vehicles, setVehicles] = useState<VehicleOverview[]>([]);
  const [history, setHistory] = useState<MaintenanceHistoryRow[]>([]);
  const [schedules, setSchedules] = useState<MaintenanceScheduleRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Log / edit form state
  const [editingRecordId, setEditingRecordId] = useState<string | undefined>(undefined);
  const [logVehicleId, setLogVehicleId] = useState("");
  const [logDate, setLogDate] = useState("");
  const [logEngineHours, setLogEngineHours] = useState("");
  const [logServiceType, setLogServiceType] = useState("");
  const [logDescription, setLogDescription] = useState("");
  const [logCost, setLogCost] = useState("");

  // Schedule form state
  const [editingScheduleId, setEditingScheduleId] = useState<string | undefined>(undefined);
  const [schedVehicleId, setSchedVehicleId] = useState("");
  const [schedServiceType, setSchedServiceType] = useState("");
  const [schedIntervalHours, setSchedIntervalHours] = useState("");
  const [schedIntervalDays, setSchedIntervalDays] = useState("");
  const [schedNextDueHours, setSchedNextDueHours] = useState("");
  const [schedNextDueDate, setSchedNextDueDate] = useState("");

  // History filter state
  const [historySearch, setHistorySearch] = useState("");
  const [historyVehicleFilter, setHistoryVehicleFilter] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [ov, hist, sched] = await Promise.all([
      getFleetOverview(),
      getMaintenanceHistory(),
      getMaintenanceSchedules(),
    ]);
    if (ov.success) {
      setVehicles(ov.vehicles as VehicleOverview[]);
    } else {
      setError(ov.message ?? "Failed to load fleet overview.");
    }
    if (hist.success) {
      setHistory(hist.records as MaintenanceHistoryRow[]);
    }
    if (sched.success) {
      setSchedules(sched.schedules as MaintenanceScheduleRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function resetLogForm() {
    setEditingRecordId(undefined);
    setLogVehicleId("");
    setLogDate("");
    setLogEngineHours("");
    setLogServiceType("");
    setLogDescription("");
    setLogCost("");
  }

  function startEditRecord(r: MaintenanceHistoryRow) {
    setError("");
    setMessage("");
    setEditingRecordId(r.id);
    setLogVehicleId(r.vehicleId);
    setLogDate(new Date(r.date).toISOString().slice(0, 10));
    setLogEngineHours(String(r.engineHours));
    setLogServiceType(r.serviceType);
    setLogDescription(r.description ?? "");
    setLogCost(String(r.cost));
    setActiveTab("log");
  }

  async function submitMaintenanceLog() {
    setError("");
    setMessage("");
    if (!logVehicleId || !logServiceType) {
      setError("Vehicle and service type are required.");
      return;
    }
    setLoading(true);
    const res = await saveMaintenanceRecord(
      {
        id: editingRecordId,
        vehicleId: logVehicleId,
        date: logDate || new Date().toISOString(),
        engineHours: parseFloat(logEngineHours) || 0,
        serviceType: logServiceType,
        description: logDescription || undefined,
        cost: logCost ? parseFloat(logCost) : 0,
      },
      getSessionToken()
    );
    setLoading(false);
    if (res.success) {
      setMessage(editingRecordId ? "Maintenance record updated." : "Maintenance record saved.");
      resetLogForm();
      void loadAll();
    } else {
      setError(res.message ?? "Failed to save maintenance record.");
    }
  }

  async function handleDeleteRecord(id: string) {
    setError("");
    setMessage("");
    const res = await deleteMaintenanceRecord(id, getSessionToken());
    if (res.success) {
      setMessage("Maintenance record deleted.");
      void loadAll();
    } else {
      setError(res.message ?? "Failed to delete maintenance record.");
    }
  }

  function resetScheduleForm() {
    setEditingScheduleId(undefined);
    setSchedVehicleId("");
    setSchedServiceType("");
    setSchedIntervalHours("");
    setSchedIntervalDays("");
    setSchedNextDueHours("");
    setSchedNextDueDate("");
  }

  function startEditSchedule(s: MaintenanceScheduleRow) {
    setError("");
    setMessage("");
    setEditingScheduleId(s.id);
    setSchedVehicleId(s.vehicleId);
    setSchedServiceType(s.serviceType);
    setSchedIntervalHours(s.intervalHours != null ? String(s.intervalHours) : "");
    setSchedIntervalDays(s.intervalDays != null ? String(s.intervalDays) : "");
    setSchedNextDueHours(s.nextDueHours != null ? String(s.nextDueHours) : "");
    setSchedNextDueDate(s.nextDueDate ? new Date(s.nextDueDate).toISOString().slice(0, 10) : "");
  }

  async function submitSchedule() {
    setError("");
    setMessage("");
    if (!schedVehicleId || !schedServiceType) {
      setError("Vehicle and service type are required for PM schedule.");
      return;
    }
    setLoading(true);
    const res = await saveMaintenanceSchedule(
      {
        id: editingScheduleId,
        vehicleId: schedVehicleId,
        serviceType: schedServiceType,
        intervalHours: schedIntervalHours ? parseFloat(schedIntervalHours) : undefined,
        intervalDays: schedIntervalDays ? parseInt(schedIntervalDays, 10) : undefined,
        nextDueHours: schedNextDueHours ? parseFloat(schedNextDueHours) : undefined,
        nextDueDate: schedNextDueDate || undefined,
      },
      getSessionToken()
    );
    setLoading(false);
    if (res.success) {
      setMessage(editingScheduleId ? "PM schedule updated." : "PM schedule saved.");
      resetScheduleForm();
      void loadAll();
    } else {
      setError(res.message ?? "Failed to save PM schedule.");
    }
  }

  async function handleDeleteSchedule(id: string) {
    setError("");
    setMessage("");
    const res = await deleteMaintenanceSchedule(id, getSessionToken());
    if (res.success) {
      setMessage("PM schedule deleted.");
      void loadAll();
    } else {
      setError(res.message ?? "Failed to delete PM schedule.");
    }
  }

  const filteredHistory = useMemo(() => {
    const query = historySearch.trim().toLowerCase();
    return history.filter((r) => {
      if (historyVehicleFilter && r.vehicleId !== historyVehicleFilter) return false;
      if (!query) return true;
      return (
        (r.vehicle?.vehicleNumber ?? "").toLowerCase().includes(query) ||
        r.serviceType.toLowerCase().includes(query) ||
        (r.description ?? "").toLowerCase().includes(query)
      );
    });
  }, [history, historySearch, historyVehicleFilter]);

  function handleExportHistory() {
    const excelData = filteredHistory.map((r) => ({
      Date: formatDate(r.date),
      Vehicle: r.vehicle?.vehicleNumber ?? "-",
      "Service Type": r.serviceType,
      "Engine Hours": r.engineHours,
      "Cost (INR)": r.cost,
      Notes: r.description ?? "",
    }));
    exportToExcel(excelData, "Fleet_Maintenance_History", "MaintenanceHistory");
  }

  const summary = useMemo(() => {
    let overdueCount = 0;
    let totalMaint = 0;
    let totalFuel = 0;
    for (const v of vehicles) {
      if (v.dueStatus === "overdue") overdueCount++;
      totalMaint += v.totalMaintenanceCost;
      totalFuel += v.totalFuelCost ?? 0;
    }
    return {
      vehicleCount: vehicles.length,
      overdueCount,
      totalMaint,
      totalFuel,
    };
  }, [vehicles]);

  const tabs: { key: "overview" | "schedules" | "log" | "history"; label: string }[] = [
    { key: "overview", label: "Vehicle Overview" },
    { key: "schedules", label: "PM Schedules" },
    { key: "log", label: "Log Maintenance" },
    { key: "history", label: "Maintenance History" },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Fleet Maintenance</h1>
          <p className="text-muted-foreground mt-1">
            Manage vehicle maintenance, engine hours, fuel consumption, and PM schedules.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setActiveTab("overview")}>
            <Truck className="w-4 h-4 mr-2" />
            Overview
          </Button>
          <Button variant="outline" onClick={() => setActiveTab("schedules")}>
            <Calendar className="w-4 h-4 mr-2" />
            Schedules
          </Button>
          <Button onClick={() => setActiveTab("log")}>
            <Plus className="w-4 h-4 mr-2" />
            Log Maintenance
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Tracked Vehicles</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{summary.vehicleCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Overdue PM</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={cn("text-2xl font-bold tabular-nums", summary.overdueCount > 0 && "text-destructive")}>
              {summary.overdueCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Fuel Consumed Cost</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{formatCurrency(summary.totalFuel)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Maint. Cost</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{formatCurrency(summary.totalMaint)}</div>
          </CardContent>
        </Card>
      </div>

      <div className="flex border-b overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            className={`py-3 px-6 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
              activeTab === tab.key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {message && <p className="text-sm text-emerald-600">{message}</p>}

      {/* Overview Tab */}
      {activeTab === "overview" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5" /> Fleet KPI
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Engine Hours</TableHead>
                    <TableHead className="text-right">Trips</TableHead>
                    <TableHead className="text-right">Fuel Consumed</TableHead>
                    <TableHead>Last Service</TableHead>
                    <TableHead>Next Due</TableHead>
                    <TableHead className="text-right">Maint. Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicles.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="font-medium">{v.vehicleNumber}</TableCell>
                      <TableCell>{v.vehicleType || "-"}</TableCell>
                      <TableCell className="text-right tabular-nums">{v.engineHours.toFixed(1)}</TableCell>
                      <TableCell className="text-right tabular-nums">{v.tripCount}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {(v.totalFuelLitres ?? 0) > 0 || (v.totalFuelCost ?? 0) > 0 ? (
                          <div>
                            <div>{(v.totalFuelLitres ?? 0).toFixed(1)} L</div>
                            <div className="text-xs text-muted-foreground">
                              {formatCurrency(v.totalFuelCost ?? 0)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {v.lastServiceDate ? (
                          <span>
                            {formatDate(v.lastServiceDate)}
                            <span className="text-xs text-muted-foreground ml-1">({v.lastServiceType})</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          {v.dueStatus === "overdue" && (
                            <Badge variant="destructive" className="w-fit">Overdue</Badge>
                          )}
                          {v.dueStatus === "due_soon" && (
                            <Badge variant="secondary" className="w-fit bg-amber-100 text-amber-900">Due Soon</Badge>
                          )}
                          {v.nextScheduleDue ? (
                            <span className="text-xs">{formatDate(v.nextScheduleDue)}</span>
                          ) : v.nextScheduleDueHours != null ? (
                            <span className="text-xs tabular-nums">{v.nextScheduleDueHours.toFixed(1)} hrs</span>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(v.totalMaintenanceCost)}</TableCell>
                    </TableRow>
                  ))}
                  {vehicles.length === 0 && !loading && (
                    <TableRow>
                      <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                        No vehicles found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* PM Schedules Tab */}
      {activeTab === "schedules" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" />
                {editingScheduleId ? "Edit PM Schedule" : "Create PM Schedule"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="grid gap-2">
                  <Label htmlFor="schedVehicle">Vehicle</Label>
                  <select
                    id="schedVehicle"
                    className="h-10 rounded-md border bg-background px-3 text-sm"
                    value={schedVehicleId}
                    onChange={(e) => setSchedVehicleId(e.target.value)}
                  >
                    <option value="">Select vehicle...</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>{v.vehicleNumber}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="schedServiceType">Service Type</Label>
                  <Input
                    id="schedServiceType"
                    placeholder="e.g. 500 Hr Oil Service"
                    value={schedServiceType}
                    onChange={(e) => setSchedServiceType(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="schedIntervalHours">Interval Hours</Label>
                  <Input
                    id="schedIntervalHours"
                    type="number"
                    step="1"
                    min="0"
                    placeholder="e.g. 500"
                    value={schedIntervalHours}
                    onChange={(e) => setSchedIntervalHours(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="schedIntervalDays">Interval Days</Label>
                  <Input
                    id="schedIntervalDays"
                    type="number"
                    step="1"
                    min="0"
                    placeholder="e.g. 90"
                    value={schedIntervalDays}
                    onChange={(e) => setSchedIntervalDays(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="schedNextDueHours">Next Due Hours</Label>
                  <Input
                    id="schedNextDueHours"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="e.g. 2500"
                    value={schedNextDueHours}
                    onChange={(e) => setSchedNextDueHours(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="schedNextDueDate">Next Due Date</Label>
                  <Input
                    id="schedNextDueDate"
                    type="date"
                    value={schedNextDueDate}
                    onChange={(e) => setSchedNextDueDate(e.target.value)}
                  />
                </div>
                <div className="md:col-span-3 flex gap-2">
                  <Button onClick={() => void submitSchedule()} disabled={loading}>
                    {loading ? "Saving..." : editingScheduleId ? "Update Schedule" : "Save PM Schedule"}
                  </Button>
                  {editingScheduleId && (
                    <Button variant="outline" onClick={resetScheduleForm} disabled={loading}>
                      Cancel Edit
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Active Preventive Maintenance Schedules</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Vehicle</TableHead>
                      <TableHead>Service Type</TableHead>
                      <TableHead className="text-right">Interval</TableHead>
                      <TableHead className="text-right">Current / Due Hrs</TableHead>
                      <TableHead>Next Due Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {schedules.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">{s.vehicle?.vehicleNumber ?? "-"}</TableCell>
                        <TableCell>{s.serviceType}</TableCell>
                        <TableCell className="text-right tabular-nums text-xs text-muted-foreground">
                          {[
                            s.intervalHours != null ? `${s.intervalHours}h` : null,
                            s.intervalDays != null ? `${s.intervalDays}d` : null,
                          ]
                            .filter(Boolean)
                            .join(" / ") || "-"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {s.nextDueHours != null
                            ? `${(s.currentEngineHours ?? 0).toFixed(1)} / ${s.nextDueHours.toFixed(1)}`
                            : "-"}
                        </TableCell>
                        <TableCell>{s.nextDueDate ? formatDate(s.nextDueDate) : "-"}</TableCell>
                        <TableCell>
                          {s.status === "overdue" ? (
                            <Badge variant="destructive">Overdue</Badge>
                          ) : s.status === "due_soon" ? (
                            <Badge variant="secondary" className="bg-amber-100 text-amber-900">Due Soon</Badge>
                          ) : (
                            <Badge variant="outline">Scheduled</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Edit schedule"
                              onClick={() => startEditSchedule(s)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Delete schedule"
                              onClick={() => void handleDeleteSchedule(s.id)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                    {schedules.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                          No PM schedules configured.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Log Maintenance Tab */}
      {activeTab === "log" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wrench className="h-5 w-5" />
              {editingRecordId ? "Edit Maintenance Entry" : "Log Maintenance Entry"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <div>
                <strong>Accounting Notice:</strong> Maintenance cost logged here is for fleet tracking and PM cost-per-vehicle reporting only. It does <strong>not</strong> create a Day Book cash/bank outflow — record actual supplier/repair payments separately in Expenses (Vehicle Maintenance) to avoid double counting.
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="fleetVehicle">Vehicle</Label>
                <select
                  id="fleetVehicle"
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                  value={logVehicleId}
                  onChange={(e) => setLogVehicleId(e.target.value)}
                >
                  <option value="">Select vehicle...</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.vehicleNumber}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fleetServiceType">Service Type</Label>
                <Input
                  id="fleetServiceType"
                  placeholder="e.g. Oil Change, Tyre Replace"
                  value={logServiceType}
                  onChange={(e) => setLogServiceType(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fleetDate">Date</Label>
                <Input
                  id="fleetDate"
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fleetEngineHours">Engine Hours</Label>
                <Input
                  id="fleetEngineHours"
                  type="number"
                  step="0.1"
                  min="0"
                  placeholder="0.0"
                  value={logEngineHours}
                  onChange={(e) => setLogEngineHours(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fleetCost">Cost (INR)</Label>
                <Input
                  id="fleetCost"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={logCost}
                  onChange={(e) => setLogCost(e.target.value)}
                />
              </div>
              <div className="grid gap-2 md:col-span-2">
                <Label htmlFor="fleetDescription">Notes</Label>
                <Input
                  id="fleetDescription"
                  placeholder="Additional details..."
                  value={logDescription}
                  onChange={(e) => setLogDescription(e.target.value)}
                />
              </div>
              <div className="md:col-span-2 flex gap-2">
                <Button onClick={() => void submitMaintenanceLog()} disabled={loading}>
                  {loading ? "Saving..." : editingRecordId ? "Update Maintenance Record" : "Save Maintenance Record"}
                </Button>
                {editingRecordId && (
                  <Button variant="outline" onClick={resetLogForm} disabled={loading}>
                    Cancel Edit
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* History Tab */}
      {activeTab === "history" && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" /> Maintenance History
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Search service, vehicle, notes..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="w-56"
              />
              <select
                className="h-10 rounded-md border bg-background px-3 text-sm"
                value={historyVehicleFilter}
                onChange={(e) => setHistoryVehicleFilter(e.target.value)}
              >
                <option value="">All Vehicles</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.vehicleNumber}</option>
                ))}
              </select>
              <Button variant="outline" onClick={handleExportHistory} disabled={filteredHistory.length === 0}>
                <Download className="h-4 w-4 mr-2" /> Export Excel
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Service Type</TableHead>
                    <TableHead className="text-right">Engine Hrs</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredHistory.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{formatDate(r.date)}</TableCell>
                      <TableCell className="font-medium">{r.vehicle?.vehicleNumber ?? "-"}</TableCell>
                      <TableCell>{r.serviceType}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.engineHours.toFixed(1)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(r.cost)}</TableCell>
                      <TableCell className="max-w-48 truncate">{r.description || "-"}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Edit record"
                            onClick={() => startEditRecord(r)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Delete record"
                            onClick={() => void handleDeleteRecord(r.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredHistory.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                        No maintenance records found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
