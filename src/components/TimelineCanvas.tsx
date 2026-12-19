import { Cursors } from '../features/timeline-sharing/Live';
import { ProcessDialog, ProcessTracks } from '../features/timeline-explorer/ProcessTracks';
import React, { useState } from 'react';
import { CategoryBoard } from './CategoryBoard';
import { BottomScrubber } from './BottomScrubber';
import { useTimelineFilters } from '../features/timeline-explorer/useTimelineFilters';
import { useTimelineViewport } from '../features/timeline-explorer/useTimelineViewport';
import { useActivities } from '../features/timeline-explorer/useActivities';
import { useCanvasTools } from '../features/timeline-explorer/useCanvasTools';
import { TimelineControls } from '../features/timeline-explorer/TimelineControls';
import { Timeline2D } from '../features/timeline-explorer/Timeline2D';
import { Timeline3D } from '../features/timeline-explorer/Timeline3D';
import { TimelineIndex } from '../features/timeline-explorer/TimelineIndex';
import { TimelineCompare } from '../features/timeline-explorer/TimelineCompare';
import { TimelineTour } from '../features/timeline-explorer/TimelineTour';
import type { TimelineCanvasProps } from '../features/timeline-explorer/types';

const CommandWheel = React.lazy(() => import('./CommandWheel').then(({ CommandWheel }) => ({ default: CommandWheel })));
const Classroom = React.lazy(() => import('../features/classroom/Classroom'));

export const TimelineCanvas: React.FC<TimelineCanvasProps> = (canvas) => {
  const filters = useTimelineFilters(canvas.timeline.stories, canvas.timeline.processes);
  const viewport = useTimelineViewport(canvas, filters);
  const activities = useActivities(canvas, filters.sortedAllStories);
  const tools = useCanvasTools(canvas, viewport, activities, filters.sortedAllStories);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const images = { failedImages, setFailedImages };
  const {
    renderHeader,
    onDuplicate,
    timeline,
    onCenterYearChange,
    onZoomChange,
    selectedStoryId,
    onEditStory,
    onCreateAt,
    onMoveStory,
    canEdit,
  } = canvas;
  const { hiddenCategoryIds, filteredStories, setSearchQuery, setHiddenCategoryIds } = filters;
  const {
    stageRef,
    stageWidth,
    dragging,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    categoryBoard,
    centerYear,
    visibleSpan,
    columns,
    centerIndicator,
    jumpId,
    jumpToAdjacentStory,
    fitRange,
  } = viewport;
  const { tourStory } = activities;
  const {
    canvasRef,
    fullscreen,
    expanded,
    backgroundVisible,
    wheel,
    renaming,
    dismissWheel,
    editable,
    onOpenStoryModal,
    handleStageKeys,
    launchWheel,
    target,
    commands,
    setRenaming,
  } = tools;
  // Keep the process disclosure state when a track is reparented to another lane.
  const [collapsedProcesses, setCollapsedProcesses] = useState<string[]>([]);
  const [requestedDetail, setRequestedDetail] = useState<string | null>(null);
  const processTracks = {
    requestedDetail,
    setRequestedDetail,
    collapsed: collapsedProcesses,
    setCollapsed: setCollapsedProcesses,
    processes: filters.filteredProcesses,
    stories: filteredStories,
    viewport: viewport.window,
    selected: tourStory?.id ?? selectedStoryId ?? jumpId,
    open: tools.openProcess,
    onOpenStory: onOpenStoryModal,
    onEditStory: editable ? onEditStory : undefined,
    onCreate: editable ? canvas.onCreateInProcess : undefined,
    fitRange,
  };
  const fontClass =
    timeline.settings.fontFamily === 'editorial'
      ? 'font-editorial-body'
      : timeline.settings.fontFamily === 'mono'
        ? 'font-timeline-mono'
        : '';

  const headingFontClass = timeline.settings.fontFamily === 'editorial' ? 'font-editorial-display' : '';
  return (
    <div
      className={`${expanded ? '!fixed inset-0 z-50' : 'relative'} flex flex-1 flex-col overflow-hidden select-none ${fontClass}`}
      style={
        {
          backgroundColor: timeline.look.backgroundColor,
          '--primary': timeline.look.primaryColor,
        } as React.CSSProperties
      }
      ref={canvasRef}
      data-testid="timeline-canvas"
      data-view-mode={timeline.look.viewMode}
      data-editable={editable}
      data-immersive={expanded || fullscreen}
    >
      {/* Optional Background Image */}
      {backgroundVisible && timeline.look.backgroundImage && (
        <div className="pointer-events-none absolute inset-0 z-0">
          <img
            src={timeline.look.backgroundImage}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/25 to-black/65" />
        </div>
      )}

      {!expanded &&
        !fullscreen &&
        renderHeader(() => {
          setSearchQuery('');
          setHiddenCategoryIds([]);
          onCreateAt?.(centerYear, undefined, visibleSpan);
        })}
      <TimelineControls canvas={canvas} filters={filters} viewport={viewport} activities={activities} tools={tools} />
      {activities.classroomOpen !== null && (
        <React.Suspense fallback={<div role="status">Загрузка заданий…</div>}>
          <Classroom
            open={activities.classroomOpen}
            onClose={() => activities.setClassroomOpen(false)}
            title={timeline.title}
            stories={filters.sortedAllStories}
            immersive={fullscreen || expanded}
            enterFullscreen={tools.toggleFullscreen}
            exitFullscreen={tools.exitImmersiveMode}
          />
        </React.Suspense>
      )}
      {wheel && (
        <React.Suspense fallback={null}>
        <CommandWheel
          items={commands}
          onDismiss={dismissWheel}
          point={target && wheel.x != null && wheel.y != null ? { x: wheel.x, y: wheel.y } : undefined}
        />
        </React.Suspense>
      )}
      {/* Main Interactive Stage */}
      <div
        ref={stageRef}
        tabIndex={0}
        aria-label="Хронология. Стрелки — переход между событиями, плюс и минус — масштаб, 0 — вся шкала"
        onKeyDown={handleStageKeys}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative flex-1 overflow-hidden ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        {/* 2D VIEWPORT */}
        {categoryBoard ? (
          <CategoryBoard
            key={timeline.id}
            timeline={timeline}
            processTracks={processTracks}
            stories={filteredStories.filter((story) => !story.processId)}
            viewport={viewport.window}
            width={stageWidth}
            hidden={hiddenCategoryIds}
            selected={tourStory?.id ?? selectedStoryId ?? jumpId}
            onMoveProcess={editable ? canvas.onMoveProcess : undefined}
            onMove={editable ? onMoveStory : undefined}
            onCreate={editable ? onCreateAt : undefined}
            onOpen={onOpenStoryModal}
            onEdit={canEdit && !fullscreen && !expanded ? onEditStory : undefined}
            onDuplicate={editable ? onDuplicate : undefined}
            onWheelMenu={editable ? launchWheel : undefined}
            renaming={editable ? renaming : null}
            onRename={setRenaming}
            contextId={target?.id}
            onFocusPeriod={fitRange}
          />
        ) : timeline.look.viewMode === '2d' ? (
          <Timeline2D
            processes={processTracks}
            canvas={canvas}
            viewport={viewport}
            activities={activities}
            tools={tools}
            images={images}
            headingFontClass={headingFontClass}
          />
        ) : (
          <div className="process-scene">
            <div className="process-gallery linear-scroll lenta-scroll">
              <ProcessTracks {...processTracks} compact />
            </div>
            <Timeline3D
              canvas={canvas}
              viewport={viewport}
              tools={tools}
              images={images}
              headingFontClass={headingFontClass}
            />
          </div>
        )}
        <Cursors viewport={viewport.window} stage={stageRef} width={stageWidth} board={categoryBoard} mode={timeline.look.viewMode} />
        <TimelineCompare canvas={canvas} activities={activities} tools={tools} images={images} />
        <TimelineIndex canvas={canvas} filters={filters} activities={activities} tools={tools} />
        <TimelineTour filters={filters} activities={activities} tools={tools} />
        <span className="sr-only" data-testid="current-date-indicator">
          {centerIndicator}
        </span>
      </div>

      {tools.activeProcess && (
        <ProcessDialog
          process={tools.activeProcess}
          timeline={timeline}
          close={tools.closeProcess}
          onOpenStory={onOpenStoryModal}
          fitRange={fitRange}
          onEdit={editable ? canvas.onEditProcess : undefined}
          onCreate={editable ? canvas.onCreateInProcess : undefined}
        />
      )}
      {/* SIGNATURE INTERACTIVE BOTTOM SCRUBBER & RULER */}

      <BottomScrubber
        timeline={timeline}
        stories={filteredStories}
        processes={filters.filteredProcesses}
        categoryBoard={categoryBoard}
        columns={columns}
        onJump={jumpToAdjacentStory}
        onZoom={onZoomChange}
        wheelOpen={!!wheel}
        onWheelMenu={() => (wheel ? dismissWheel() : launchWheel())}
        centerYear={centerYear}
        visibleSpan={visibleSpan}
        onCenterYearChange={onCenterYearChange}
      />
    </div>
  );
};
