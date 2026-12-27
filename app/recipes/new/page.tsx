"use client";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Recipe } from "@/lib/types";
import RecipeBuilder from "@/components/RecipeBuilder";

export default function NewRecipe() {
  const router = useRouter();
  return (
    <>
      <h1>New recipe</h1>
      <RecipeBuilder onSave={async (r) => {
        const saved = await api<Recipe>("/api/recipes", { body: r });
        router.replace(`/recipes/${saved.id}`);
      }} />
    </>
  );
}
