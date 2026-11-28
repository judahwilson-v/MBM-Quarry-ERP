"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Wrench, Settings, Calendar, Clock, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { getFleetOverview, getMaintenanceHistory, saveMaintenanceRecord } from "@/app/actions/fleet";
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
  nextScheduleType: string | null;
  totalMaintenanceCost: number;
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

export function FleetPage() {
  const [activeTab, setActiveTab] = useState("overview");
  const [vehicles, setVehicles] = useState<VehicleOverview[]>([]);
  const [history, setHistory] = useState<MaintenanceHistoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Log form state
  const [logVehicleId, setLogVehicleId] = useState("");
  const [logDate, setLogDate] = useState("");
  const [logEngineHours, setLogEngineHours] = useState("");
  const [logServiceType, setLogServiceType] = useState("");
  const [logDescription, setLogDescription] = useState("");
  const [logCost, setLogCost] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    const res = await getFleetOverview();
    if (res.success) {
      setVehicles(res.vehicles as VehicleOverview[]);
    } else {
      setError(res.message ?? "Failed to load fleet overview.");
    }
    setLoading(false);
  }, []);

  const loadHistory = useCallback(async () => {
    const res = await getMaintenanceHistory();
    if (res.success) {
      setHistory(res.records as MaintenanceHistoryRow[]);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
    void loadHistory();
  }, [loadOverview, loadHistory]);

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
      setMessage("Maintenance record saved.");
      setLogVehicleId("");
      setLogDate("");
      setLogEngineHours("");
      setLogServiceType("");
      setLogDescription("");
      setLogCost("");
      void loadOverview();
      void loadHistory();
    } else {
      setError(res.message ?? "Failed to save maintenance record.");
    }
  }

  const tabs = [
    { key: "overview", label: "Vehicle Overview" },
    { key: "log", label: "Log Maintenance" },
    { key: "history", label: "Maintenance History" },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Fleet Maintenance</h1>
          <p className="text-muted-foreground mt-1">
            Manage vehicle maintenance, engine hours, and schedules.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setActiveTab("overview")}>
            <Truck className="w-4 h-4 mr-2" />
            Overview
          </Button>
          <Button onClick={() => setActiveTab("log")}>
            <Plus className="w-4 h-4 mr-2" />
            Log Maintenance
          </Button>
        </div>
      </div>

      <div className="flex border-b">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            className={`py-3 px-6 text-sm font-medium border-b-2 transition-colors ${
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
                        {v.nextScheduleDue ? (
                          <span className={cn(
                            new Date(v.nextScheduleDue) < new Date() && "text-destructive font-semibold"
                          )}>
                            {formatDate(v.nextScheduleDue)}
                            {new Date(v.nextScheduleDue) < new Date() && " ⚠ Overdue"}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(v.totalMaintenanceCost)}</TableCell>
                    </TableRow>
                  ))}
                  {vehicles.length === 0 && !loading && (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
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

      {/* Log Maintenance Tab */}
      {activeTab === "log" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wrench className="h-5 w-5" /> Log Maintenance Entry
            </CardTitle>
          </CardHeader>
          <CardContent>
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
                  placeholder="0.0"
                  value={logEngineHours}
                  onChange={(e) => setLogEngineHours(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fleetCost">Cost (₹)</Label>
                <Input
                  id="fleetCost"
                  type="number"
                  step="0.01"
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
              <div className="md:col-span-2">
                <Button onClick={() => void submitMaintenanceLog()} disabled={loading}>
                  {loading ? "Saving..." : "Save Maintenance Record"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* History Tab */}
      {activeTab === "history" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" /> Maintenance History
            </CardTitle>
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
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{formatDate(r.date)}</TableCell>
                      <TableCell className="font-medium">{r.vehicle?.vehicleNumber ?? "-"}</TableCell>
                      <TableCell>{r.serviceType}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.engineHours.toFixed(1)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(r.cost)}</TableCell>
                      <TableCell className="max-w-48 truncate">{r.description || "-"}</TableCell>
                    </TableRow>
                  ))}
                  {history.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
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
