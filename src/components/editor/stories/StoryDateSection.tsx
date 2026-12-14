import { shiftDate } from '../../../domain/time/calendar';
import type { Story } from '../../../types/timeline';
import { dateToDecimalYear } from '../../../utils/dateUtils';
import { DateFieldGroup } from '../DateFieldGroup';

export function StoryDateSection({
  activeStory,
  updateField,
  onFocusStoryDate,
}: {
  activeStory: Story;
  updateField: (patch: Partial<Story>) => void;
  onFocusStoryDate: (year: number) => void;
}) {
  return (
    <>
      {' '}
      {/* Start Date */}
      <DateFieldGroup
        key={`${activeStory.id}:start`}
        label="Дата начала"
        value={activeStory.startDate}
        onChange={(nextDate) => {
          updateField({ startDate: nextDate });
          onFocusStoryDate(dateToDecimalYear(nextDate));
        }}
        allowTimeAndFormat
      />
      {/* End Date Toggle */}
      <div className="pt-1">
        {!activeStory.endDate ? (
          <button
            type="button"
            onClick={() =>
              updateField({
                endDate: shiftDate(activeStory.startDate, 1, 100),
              })
            }
            className="text-xs font-semibold text-blue-600 hover:text-blue-800"
          >
            + Добавить дату окончания
          </button>
        ) : (
          <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50/70 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-700">Промежуток времени</span>
              <button
                type="button"
                onClick={() => updateField({ endDate: null })}
                className="text-xs font-medium text-rose-600 hover:text-rose-800"
              >
                Убрать дату окончания
              </button>
            </div>
            <DateFieldGroup
              key={`${activeStory.id}:end`}
              label="Дата окончания"
              value={activeStory.endDate}
              onChange={(nextEnd) => updateField({ endDate: nextEnd })}
              compact
            />
          </div>
        )}
      </div>
    </>
  );
}
