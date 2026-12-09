"use client";

import { useState, useCallback } from "react";
import { api } from "@/lib/api";

export type AdminCategory = {
  id: string;
  number: string;
  title: string;
  titleAr?: string;
  image: string;
  itemCount: number;
};

function mapCategory(raw: Record<string, unknown>): AdminCategory {
  return {
    id: raw.id as string,
    number: raw.number as string,
    title: raw.title as string,
    titleAr: (raw.title_ar as string) ?? undefined,
    image: raw.image as string,
    itemCount: ((raw.items as unknown[]) ?? []).length,
  };
}

export function useCategories() {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<Record<string, unknown>[]>("/admin/categories");
      setCategories(data.map(mapCategory));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load categories.");
    } finally {
      setLoading(false);
    }
  }, []);

  const addCategory = useCallback(
    async (category: Omit<AdminCategory, "id" | "itemCount">) => {
      const data = await api.post<Record<string, unknown>>("/admin/categories", {
        number: category.number,
        title: category.title,
        title_ar: category.titleAr ?? "",
        image: category.image,
      });
      setCategories((prev) => [...prev, { ...mapCategory(data), itemCount: 0 }]);
    },
    []
  );

  const updateCategory = useCallback(
    async (id: string, updates: Partial<AdminCategory>) => {
      const body: Record<string, unknown> = {};
      if (updates.number !== undefined) body.number = updates.number;
      if (updates.title !== undefined) body.title = updates.title;
      if (updates.titleAr !== undefined) body.title_ar = updates.titleAr;
      if (updates.image !== undefined) body.image = updates.image;
      const data = await api.put<Record<string, unknown>>(`/admin/categories/${id}`, body);
      const updated = mapCategory(data);
      setCategories((prev) =>
        prev.map((cat) => (cat.id === id ? { ...cat, ...updated, itemCount: cat.itemCount } : cat))
      );
    },
    []
  );

  /** Saves the order of every category. The live menu page follows it. */
  const reorderCategories = useCallback(async (orderedIds: string[]) => {
    const data = await api.put<Record<string, unknown>[]>("/admin/categories/order", { ids: orderedIds });
    setCategories(data.map(mapCategory));
  }, []);

  const deleteCategory = useCallback(async (id: string) => {
    await api.delete(`/admin/categories/${id}`);
    setCategories((prev) => prev.filter((cat) => cat.id !== id));
  }, []);

  return { categories, loading, error, fetchCategories, addCategory, updateCategory, reorderCategories, deleteCategory };
}
