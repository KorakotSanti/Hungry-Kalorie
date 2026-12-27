"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Recipe } from "@/lib/types";
import RecipeBuilder from "@/components/RecipeBuilder";

export default function EditRecipe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [r, setR] = useState<Recipe | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api<Recipe>(`/api/recipes/${id}`).then(setR).catch((e) => setErr(e.message)); }, [id]);

  if (err) return <div className="error">{err}</div>;
  if (!r) return <div className="muted">Loading…</div>;
  return (
    <>
      <h1>Edit recipe</h1>
      <RecipeBuilder initial={r} onSave={async (body) => {
        await api(`/api/recipes/${id}`, { method: "PUT", body });
        router.replace(`/recipes/${id}`);
      }} />
    </>
  );
}
