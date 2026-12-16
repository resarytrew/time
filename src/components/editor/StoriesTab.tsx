import { StoryForm } from './stories/StoryForm';
import { StoryList } from './stories/StoryList';
import { StoryCreateForm } from './stories/StoryCreateForm';
import { useStoryEditor } from './stories/useStoryEditor';
import type { StoriesTabProps } from './stories/useStoryEditor';

export function StoriesTab(props: StoriesTabProps) {
  const editor = useStoryEditor(props);
  if (editor.creation.isCreating) return <StoryCreateForm editor={editor.creation} props={props} />;
  if (editor.activeStory) return <StoryForm key={editor.activeStory.id} editor={editor} props={props} />;
  return <StoryList editor={editor} props={props} />;
}
