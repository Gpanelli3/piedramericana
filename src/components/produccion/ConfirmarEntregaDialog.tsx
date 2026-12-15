"use client";

import { CircleCheck } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Qué se entrega: cliente y trabajo, para no marcar el equivocado. */
  detalle: string;
  onConfirmar: () => void;
};

/** Pregunta antes de marcar una entrega: desde la app no se puede deshacer. */
export function ConfirmarEntregaDialog({ open, onOpenChange, detalle, onConfirmar }: Props) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Ya se entregó este trabajo?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-semibold text-foreground">{detalle}</span>
            <br />
            La OT queda como entregada. No se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirmar}>
            <CircleCheck className="h-4 w-4" aria-hidden />
            Sí, entregada
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
