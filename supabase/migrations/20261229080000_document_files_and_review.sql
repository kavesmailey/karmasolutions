-- Documents now carry a file and need review.
-- Vendor (or admin) uploads; admin or editor approves or rejects.

-- Only local test rows exist: the table is not on the server yet.
delete from public.supplier_documents;

alter table public.supplier_documents
  add column file_path text not null unique,
  add column status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  add column reviewed_by uuid references auth.users(id) on delete set null,
  add column reviewed_at timestamptz,
  add constraint supplier_documents_path_in_own_folder
    check (file_path like supplier_id::text || '/%');

create function public.stamp_document_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.reviewed_by := null;
    new.reviewed_at := null;
  elsif new.status is distinct from old.status then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

create trigger supplier_documents_stamp_review
  before insert or update on public.supplier_documents
  for each row execute function public.stamp_document_review();

-- reviewers may change the status and nothing else
revoke update on public.supplier_documents from authenticated;
grant update (status) on public.supplier_documents to authenticated;

drop policy supplier_documents_write_admin on public.supplier_documents;

create policy supplier_documents_insert
  on public.supplier_documents for insert to authenticated
  with check (
    public.get_my_role() = 'admin'
    or (public.get_my_role() = 'vendor'
        and supplier_id = public.get_my_supplier_id()
        and status = 'pending')
  );

create policy supplier_documents_review
  on public.supplier_documents for update to authenticated
  using (public.get_my_role() in ('admin', 'editor'))
  with check (public.get_my_role() in ('admin', 'editor'));

create policy supplier_documents_delete
  on public.supplier_documents for delete to authenticated
  using (
    public.get_my_role() = 'admin'
    or (public.get_my_role() = 'vendor'
        and supplier_id = public.get_my_supplier_id()
        and status <> 'approved')
  );

-- private bucket, 5 MB, PDF / JPG / PNG. Files live in <supplier_id>/<name>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('supplier-documents', 'supplier-documents', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png']);

create policy supplier_documents_files_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'supplier-documents'
    and (public.get_my_role() in ('admin', 'editor')
         or (public.get_my_role() = 'vendor'
             and (storage.foldername(name))[1] = public.get_my_supplier_id()::text))
  );

create policy supplier_documents_files_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'supplier-documents'
    and (public.get_my_role() = 'admin'
         or (public.get_my_role() = 'vendor'
             and (storage.foldername(name))[1] = public.get_my_supplier_id()::text))
  );

create policy supplier_documents_files_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'supplier-documents'
    and (public.get_my_role() = 'admin'
         or (public.get_my_role() = 'vendor'
             and (storage.foldername(name))[1] = public.get_my_supplier_id()::text
             and not exists (
               select 1 from public.supplier_documents d
                where d.file_path = name and d.status = 'approved')))
  );
