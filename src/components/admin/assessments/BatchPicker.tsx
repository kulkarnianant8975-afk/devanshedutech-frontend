import React from 'react';
import { StaffCourse } from '../../../portal/staffApi';
import { cx } from '../../../portal/ui';

/**
 * Who a test is for: every student of the course, or any number of its batches.
 * An empty list means everyone.
 */
const BatchPicker: React.FC<{ course: StaffCourse; value: string[]; onChange: (ids: string[]) => void; idPrefix: string }> = ({ course, value, onChange, idPrefix }) => {
  const everyone = value.length === 0;
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
  return (
    <div className="space-y-2">
      <label className={cx('flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-sm', everyone ? 'border-primary bg-orange-50' : 'border-gray-200')}>
        <input type="radio" name={`${idPrefix}-who`} className="mt-1 accent-[#FF6A00]" checked={everyone} onChange={() => onChange([])} />
        <span><span className="font-semibold text-secondary">Every student of {course.name}</span><br /><span className="text-xs text-gray-600">All batches, and students who are in no batch.</span></span>
      </label>
      {course.batches.length > 0 && (
        <div className={cx('rounded-xl border p-2.5 text-sm', everyone ? 'border-gray-200' : 'border-primary bg-orange-50')}>
          <label className="flex cursor-pointer items-start gap-2">
            <input type="radio" name={`${idPrefix}-who`} className="mt-1 accent-[#FF6A00]" checked={!everyone} onChange={() => onChange([course.batches[0].id])} />
            <span><span className="font-semibold text-secondary">Only some batches</span><br /><span className="text-xs text-gray-600">Tick one or more. Each batch gets its own list of results.</span></span>
          </label>
          <div className="mt-2 flex flex-wrap gap-2 pl-6">
            {course.batches.map(b => (
              <label key={b.id} className={cx('flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-1.5', value.includes(b.id) ? 'border-primary' : 'border-gray-200')}>
                <input type="checkbox" className="accent-[#FF6A00]" checked={value.includes(b.id)} onChange={() => toggle(b.id)} /> {b.name}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default BatchPicker;
