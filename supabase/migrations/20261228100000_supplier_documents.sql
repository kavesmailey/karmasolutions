-- Supplier documents: type and expiry date only (no file upload yet).
-- Admin writes, admin and editor read, a vendor reads their own.

create table public.supplier_documents (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  doc_type text not null
    check (btrim(doc_type) <> '' and char_length(doc_type) <= 100),
  expires_on date, -- empty: the document never expires
  created_at timestamptz not null default now(),
  unique (supplier_id, doc_type)
);

alter table public.supplier_documents enable row level security;
revoke all on public.supplier_documents from anon;

create policy supplier_documents_select
  on public.supplier_documents for select to authenticated
  using (
    public.get_my_role() in ('admin', 'editor')
    or (public.get_my_role() = 'vendor' and supplier_id = public.get_my_supplier_id())
  );

create policy supplier_documents_write_admin
  on public.supplier_documents for all to authenticated
  using (public.get_my_role() = 'admin')
  with check (public.get_my_role() = 'admin');
