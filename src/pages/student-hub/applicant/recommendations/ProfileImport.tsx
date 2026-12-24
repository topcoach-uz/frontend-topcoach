import { useState } from "react";
import { Button, Checkbox } from "antd";
import { Plus } from "lucide-react";
import { useGetMyStudentProfileQuery } from "src/app/services/student-hub/studentProfileApi";
import { profileItems, type ImportKind } from "./profileItems";
import type { Translate } from "./useCopy";

/** Nothing is copied from the profile until the student ticks it and confirms. */
export function ProfileImport({ kind, disabled, onAdd, c }: {
  kind: ImportKind;
  disabled?: boolean;
  onAdd: (items: string[]) => void;
  c: Translate;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const profile = useGetMyStudentProfileQuery(undefined, { skip: !open });
  const items = profileItems(profile.data?.activitiesProfile, kind);
  const close = () => { setOpen(false); setSelected([]); };

  if (!open) {
    return (
      <Button size="small" className="rec-import__open" icon={<Plus size={14} />} disabled={disabled}
        onClick={() => setOpen(true)}>{c("importOpen")}</Button>
    );
  }
  return (
    <div className="rec-import" role="group" aria-label={c("importOpen")}>
      {profile.isLoading ? <p role="status">{c("importLoading")}</p>
        : profile.isError ? (
          <p role="alert">{c("importError")} <Button size="small" onClick={() => void profile.refetch()}>{c("retry")}</Button></p>
        ) : !items.length ? <p>{c("importEmpty")}</p> : (
          <Checkbox.Group value={selected} disabled={disabled}
            onChange={(values) => setSelected(values.map(String))}>
            {items.map((item) => <Checkbox key={item} value={item}>{item}</Checkbox>)}
          </Checkbox.Group>
        )}
      <div className="applicant-actions">
        {items.length > 0 && (
          <Button size="small" type="primary" disabled={disabled || !selected.length}
            onClick={() => { onAdd(selected); close(); }}>{c("importAdd")}</Button>
        )}
        <Button size="small" onClick={close}>{c("close")}</Button>
      </div>
    </div>
  );
}
