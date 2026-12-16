'use client'

import {
  CreditCard,
  Shield,
  Globe,
  ExternalLink,
  Info,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

export function SystemSettingsPanel() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
        <Info className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
        <p>
          La configuracion global de plataforma (credenciales de Bold, Supabase, Upstash Redis y SMTP)
          se gestiona de forma segura mediante variables de entorno en Vercel y Supabase Dashboard.
        </p>
      </div>

      {/* General Settings */}
      <Card className="bg-card border-border">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Globe className="h-5 w-5" />
              Configuracion General
            </CardTitle>
            <Badge variant="outline">Solo lectura</Badge>
          </div>
          <CardDescription>Parametros globales de la plataforma</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="systemName">Nombre del Sistema</Label>
              <Input id="systemName" value="ResGuard" disabled className="bg-input border-border" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="currency">Moneda Principal</Label>
              <Input id="currency" value="COP (Peso Colombiano)" disabled className="bg-input border-border" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="timezone">Zona Horaria</Label>
            <Input id="timezone" value="America/Bogota (UTC-5)" disabled className="bg-input border-border" />
          </div>
        </CardContent>
      </Card>

      {/* Bold Payments Settings */}
      <Card className="bg-card border-border">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-foreground">
              <CreditCard className="h-5 w-5" />
              Pasarela de Pagos (Bold)
            </CardTitle>
            <Badge variant="outline">Variables de entorno</Badge>
          </div>
          <CardDescription>
            Las llaves de Bold y el secreto del webhook se administran exclusivamente en servidor
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-border p-4">
            <div>
              <p className="font-medium text-foreground">Integracion Bold</p>
              <p className="text-sm text-muted-foreground">
                Webhook con verificacion HMAC-SHA256 e idempotencia por evento
              </p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <a href="https://panel.bold.co" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                Abrir Panel Bold
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Security */}
      <Card className="bg-card border-border">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Shield className="h-5 w-5" />
              Seguridad y Auditoria
            </CardTitle>
            <Badge variant="outline">Activo</Badge>
          </div>
          <CardDescription>Controles aplicados en el backend multi-tenant</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>• Aislamiento multi-edificio en API routes (`assertBuildingAccessAsync`) y RLS en Postgres.</p>
          <p>• Rate limiting con Upstash Redis (modo fail-closed en produccion).</p>
          <p>• Registro de auditoria de cambios de estado y plan en CRM de organizaciones.</p>
        </CardContent>
      </Card>
    </div>
  )
}
