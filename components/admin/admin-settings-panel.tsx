'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import {
  Building2,
  Car,
  Bell,
  Shield,
  Save,
  Loader2,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import type { BuildingStats } from '@/lib/types'

interface AdminSettingsPanelProps {
  building: BuildingStats
  onUpdated?: () => void
}

export function AdminSettingsPanel({ building, onUpdated }: AdminSettingsPanelProps) {
  const [name, setName] = useState(building.name)
  const [address, setAddress] = useState(building.address)
  const [totalUnits, setTotalUnits] = useState(String(building.totalUnits))
  const [visitorParkingSpots, setVisitorParkingSpots] = useState(String(building.visitorParkingSpots))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setName(building.name)
    setAddress(building.address)
    setTotalUnits(String(building.totalUnits))
    setVisitorParkingSpots(String(building.visitorParkingSpots))
  }, [building.id, building.name, building.address, building.totalUnits, building.visitorParkingSpots])

  const handleSave = async () => {
    const trimmedName = name.trim()
    const trimmedAddress = address.trim()
    const parsedUnits = parseInt(totalUnits, 10)
    const parsedVisitorParking = parseInt(visitorParkingSpots, 10)

    if (!trimmedName || !trimmedAddress) {
      toast.error('Nombre y direccion del edificio son obligatorios')
      return
    }
    if (!Number.isFinite(parsedUnits) || parsedUnits < 1) {
      toast.error('El total de unidades debe ser un numero valido mayor a 0')
      return
    }
    if (!Number.isFinite(parsedVisitorParking) || parsedVisitorParking < 0) {
      toast.error('Los parqueaderos de visitantes deben ser un numero valido')
      return
    }

    setSaving(true)
    try {
      const res = await fetch('/api/buildings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: building.id,
          name: trimmedName,
          address: trimmedAddress,
          total_units: parsedUnits,
          visitor_parking_spots: parsedVisitorParking,
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'No se pudieron guardar los cambios')
        return
      }

      toast.success('Informacion del edificio actualizada')
      onUpdated?.()
    } catch {
      toast.error('Error de red al guardar los cambios')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Building Info — persisted via PUT /api/buildings */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground">
            <Building2 className="h-5 w-5" />
            Informacion del Edificio
          </CardTitle>
          <CardDescription>Datos generales de la propiedad</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="buildingName">Nombre del Edificio</Label>
              <Input
                id="buildingName"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="bg-input border-border"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Direccion</Label>
              <Input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="bg-input border-border"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="totalUnits">Total de Unidades</Label>
              <Input
                id="totalUnits"
                type="number"
                min={1}
                value={totalUnits}
                onChange={(e) => setTotalUnits(e.target.value)}
                className="bg-input border-border"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="visitorParking">Parqueaderos de Visitantes</Label>
              <Input
                id="visitorParking"
                type="number"
                min={0}
                value={visitorParkingSpots}
                onChange={(e) => setVisitorParkingSpots(e.target.value)}
                className="bg-input border-border"
              />
            </div>
          </div>
          <div className="flex justify-end pt-2">
            <Button size="lg" onClick={handleSave} disabled={saving}>
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {saving ? 'Guardando...' : 'Guardar Cambios'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Parking Rules — upcoming */}
      <Card className="bg-card border-border opacity-75">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Car className="h-5 w-5" />
              Reglas de Parqueadero
            </CardTitle>
            <Badge variant="outline">Proximamente</Badge>
          </div>
          <CardDescription>
            Configuracion avanzada de tarifas automaticas (usa el panel de Parqueadero para gestionar cupos)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="maxFreeTime">Tiempo Gratuito (minutos)</Label>
              <Input id="maxFreeTime" type="number" defaultValue={120} disabled className="bg-input border-border" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="overtimeFee">Tarifa Tiempo Extra (COP/30min)</Label>
              <Input id="overtimeFee" type="number" defaultValue={5000} disabled className="bg-input border-border" />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Cobro Automatico</Label>
              <p className="text-sm text-muted-foreground">Cobrar automaticamente el tiempo extra al residente</p>
            </div>
            <Switch defaultChecked disabled />
          </div>
        </CardContent>
      </Card>

      {/* Notifications — upcoming */}
      <Card className="bg-card border-border opacity-75">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Bell className="h-5 w-5" />
              Notificaciones
            </CardTitle>
            <Badge variant="outline">Proximamente</Badge>
          </div>
          <CardDescription>Reglas automaticas de alertas y recordatorios por edificio</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Alertas de Visitantes</Label>
              <p className="text-sm text-muted-foreground">Notificar al residente cuando llega un visitante</p>
            </div>
            <Switch defaultChecked disabled />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Recordatorios de Pago</Label>
              <p className="text-sm text-muted-foreground">Enviar recordatorios automaticos de cuotas pendientes</p>
            </div>
            <Switch defaultChecked disabled />
          </div>
        </CardContent>
      </Card>

      {/* Security — upcoming */}
      <Card className="bg-card border-border opacity-75">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Shield className="h-5 w-5" />
              Seguridad
            </CardTitle>
            <Badge variant="outline">Proximamente</Badge>
          </div>
          <CardDescription>Politicas personalizables de porteria y horarios de silencio</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Autorizacion Previa</Label>
              <p className="text-sm text-muted-foreground">Requerir autorizacion del residente para cada visitante</p>
            </div>
            <Switch disabled />
          </div>
          <Separator />
          <div className="space-y-2">
            <Label htmlFor="quietHoursStart">Horario de Silencio</Label>
            <div className="flex items-center gap-2">
              <Input id="quietHoursStart" type="time" defaultValue="22:00" disabled className="w-32 bg-input border-border" />
              <span className="text-muted-foreground">a</span>
              <Input type="time" defaultValue="07:00" disabled className="w-32 bg-input border-border" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
