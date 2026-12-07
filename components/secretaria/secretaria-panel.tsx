'use client'

import { useCallback, useEffect, useState } from 'react'
import { FileText, Loader2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

interface DocumentRecord {
  id: string
  building_id: string
  title: string
  description?: string | null
  created_at: string
}

interface SecretariaPanelProps {
  buildingId: string
  canManage?: boolean
}

export function SecretariaPanel({ buildingId, canManage = true }: SecretariaPanelProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  const fetchDocuments = useCallback(async () => {
    if (!buildingId) return
    setLoading(true)
    try {
      const res = await fetch(`/api/documents?buildingId=${encodeURIComponent(buildingId)}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'No se pudieron cargar los documentos')
        return
      }
      setDocuments(Array.isArray(data.documents) ? data.documents : [])
    } catch {
      toast.error('Error de conexión al cargar documentos')
    } finally {
      setLoading(false)
    }
  }, [buildingId])

  useEffect(() => {
    fetchDocuments()
  }, [fetchDocuments])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !buildingId) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          building_id: buildingId,
          title: title.trim(),
          description: description.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'No se pudo registrar el documento')
        return
      }
      toast.success('Documento registrado')
      setTitle('')
      setDescription('')
      await fetchDocuments()
    } catch {
      toast.error('Error de conexión al crear documento')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    setDeletingId(id)
    try {
      const res = await fetch(`/api/documents?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'No se pudo eliminar el documento')
        return
      }
      toast.success('Documento eliminado')
      setDocuments((prev) => prev.filter((doc) => doc.id !== id))
    } catch {
      toast.error('Error de conexión al eliminar documento')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-6">
      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Plus className="h-5 w-5 text-brand" />
              Registrar documento
            </CardTitle>
            <CardDescription>
              Centraliza actas, reglamentos, manuales de convivencia y circulares oficiales del edificio.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="doc-title">Título del documento</Label>
                <Input
                  id="doc-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Acta Asamblea Ordinaria 2026"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="doc-description">Descripción (opcional)</Label>
                <Textarea
                  id="doc-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Resumen, número de acta o notas relevantes..."
                  rows={3}
                />
              </div>
              <Button type="submit" disabled={submitting || !title.trim()}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  'Crear documento'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="h-5 w-5 text-brand" />
            Archivo documental
          </CardTitle>
          <CardDescription>
            {documents.length} documento(s) registrado(s) en este edificio.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Cargando documentos...
            </div>
          ) : documents.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Aún no hay documentos registrados para este edificio.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-foreground">{doc.title}</p>
                    {doc.description && (
                      <p className="text-sm text-muted-foreground">{doc.description}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Registrado el{' '}
                      {new Intl.DateTimeFormat('es-CO', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(doc.created_at))}
                    </p>
                  </div>
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground hover:text-destructive"
                      disabled={deletingId === doc.id}
                      onClick={() => handleDelete(doc.id)}
                      aria-label={`Eliminar ${doc.title}`}
                    >
                      {deletingId === doc.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
