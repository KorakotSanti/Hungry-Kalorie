"use client";
import { use } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import FoodForm from "@/components/FoodForm";

export default function NewFood({ searchParams }: { searchParams: Promise<{ barcode?: string }> }) {
  const { barcode } = use(searchParams);
  const router = useRouter();
  return (
    <>
      <h1>New food</h1>
      <p className="muted small">Enter values per serving, exactly as printed on the label.</p>
      <FoodForm
        initial={{ barcode: barcode ?? "", source: "label" }}
        submitLabel="Save food"
        onSubmit={async (f) => {
          await api("/api/foods", { body: f });
          router.push("/foods");
        }}
      />
    </>
  );
}
