-- An editor could add brands/categories to any company, including a published
-- one, without admin approval. Same rule as locations and contacts now:
-- only a company the editor created that is still waiting for review.

drop policy supplier_offerings_insert_admin_editor on public.supplier_offerings;

create policy supplier_offerings_insert_admin_editor
  on public.supplier_offerings for insert to authenticated
  with check (
    public.get_my_role() = 'admin'
    or (
      public.get_my_role() = 'editor'
      and exists (
        select 1 from public.suppliers s
        where s.id = supplier_id and s.created_by = auth.uid() and s.status = 'pending_review'
      )
    )
  );
