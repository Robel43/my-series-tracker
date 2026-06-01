import { useNavigate } from 'react-router-dom';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  arrayMove,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronLeft, Eye, EyeOff, GripVertical, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  useDashboardLayout,
  SECTION_LABELS,
  type DashboardSectionId,
  type SectionConfig,
} from '@/hooks/useDashboardLayout';
import { toast } from 'sonner';

function SortableRow({
  section,
  onToggle,
}: {
  section: SectionConfig;
  onToggle: (id: DashboardSectionId) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: section.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <Card
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex items-center gap-2 border-0 shadow-sm p-3 bg-card',
        isDragging && 'opacity-60 shadow-lg ring-1 ring-primary/30',
        !section.visible && 'opacity-60',
      )}
    >
      <button
        {...attributes}
        {...listeners}
        aria-label="Drag to reorder"
        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground active:bg-secondary touch-none cursor-grab"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="flex-1 text-sm font-medium">{SECTION_LABELS[section.id]}</span>
      <button
        onClick={() => onToggle(section.id)}
        aria-label={section.visible ? 'Hide section' : 'Show section'}
        className={cn(
          'flex h-8 w-8 items-center justify-center rounded-lg transition-colors',
          section.visible
            ? 'text-primary bg-primary/10 hover:bg-primary/15'
            : 'text-muted-foreground bg-secondary/60 hover:bg-secondary',
        )}
      >
        {section.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
      </button>
    </Card>
  );
}

export default function CustomizeDashboardPage() {
  const navigate = useNavigate();
  const { layout, setLayout, toggleVisible, reset } = useDashboardLayout();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
  );

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIndex = layout.findIndex(s => s.id === active.id);
    const newIndex = layout.findIndex(s => s.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    setLayout(arrayMove(layout, oldIndex, newIndex));
  };

  return (
    <div className="px-4 pb-24 pt-4 space-y-4">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          aria-label="Back"
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-xl font-bold tracking-tight">Customize Dashboard</h1>
      </div>

      <p className="text-xs text-muted-foreground px-1">
        Drag the handle to reorder sections. Tap the eye to hide or show. Empty
        sections stay hidden automatically.
      </p>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={layout.map(s => s.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-2">
            {layout.map(section => (
              <SortableRow
                key={section.id}
                section={section}
                onToggle={toggleVisible}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <Button
        variant="outline"
        size="sm"
        className="w-full justify-center gap-2 bg-card border-0 shadow-sm"
        onClick={() => {
          reset();
          toast.success('Reset to default layout');
        }}
      >
        <RotateCcw className="h-4 w-4 text-primary" />
        Reset to default
      </Button>
    </div>
  );
}