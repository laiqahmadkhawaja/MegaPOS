import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import type { ProductCategory } from '../types';

export function CategoriesPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiRequest<{ categories: ProductCategory[] }>('/categories'),
  });

  const createMutation = useMutation({
    mutationFn: () => apiRequest('/categories', { method: 'POST', body: JSON.stringify({ name }) }),
    onSuccess: () => {
      notify('Category added!', 'success');
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : 'Failed.', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Category deleted.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createMutation.mutate();
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Product Categories</h1>
        <p className="text-xs text-slate-500">Organize your counter filters and inventory reports.</p>
      </div>

      {can('manage_products') && (
        <form onSubmit={handleSubmit} className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-4">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New category name (e.g. Beverages)"
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Add Category
          </button>
        </form>
      )}

      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="p-6 text-center text-xs text-slate-500">Loading...</div>
        ) : (
          (data?.categories || []).map((c) => (
            <div key={c.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">{c.name}</div>
                <div className="text-xs text-slate-500">{c.products_count ?? 0} products</div>
              </div>
              {can('manage_products') && (
                <button
                  type="button"
                  onClick={() => deleteMutation.mutate(c.id)}
                  className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
