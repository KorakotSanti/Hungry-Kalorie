"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Food } from "@/lib/types";
import FoodForm from "@/components/FoodForm";
import LogScreen from "@/components/LogScreen";

export default function EditFood({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [food, setFood] = useState<Food | null>(null);
  const [logging, setLogging] = useState(false);

  useEffect(() => { api<Food>(`/api/foods/${id}`).then(setFood); }, [id]);

  async function remove() {
    if (!confirm("Delete this food from your library? Past log entries stay.")) return;
    await api(`/api/foods/${id}`, { method: "DELETE" });
    router.push("/foods");
  }

  if (!food) return <div className="muted">Loading…</div>;
  return (
    <>
      <h1>{food.name}</h1>
      <button className="btn-block" style={{ marginBottom: 16 }} onClick={() => setLogging(true)}>Log this</button>
      <FoodForm
        initial={food}
        submitLabel="Save changes"
        onSubmit={async (f) => {
          setFood(await api(`/api/foods/${id}`, { method: "PUT", body: f }));
          router.push("/foods");
        }}
      />
      <button className="btn-danger btn-block" style={{ marginTop: 10 }} onClick={remove}>Delete food</button>
      {logging && (
        <LogScreen
          item={{ kind: "food", id: food.id, name: food.name, brand: food.brand, serving_desc: food.serving_desc, macros: food }}
          onClose={() => setLogging(false)}
        />
      )}
    </>
  );
}
