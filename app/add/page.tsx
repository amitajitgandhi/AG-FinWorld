import EntryForm from '@/components/EntryForm';

export default function AddEntryPage() {
  return (
    <div>
      <h1 className="mb-4 text-lg font-bold">Add Entry</h1>
      <EntryForm mode="add" />
    </div>
  );
}
