import { useState } from 'react'
import { IconCheck, IconPencil, IconPlus, IconTrash, IconWallet } from '../components/icons'
import { Avatar, Card, Checkbox, FieldLabel, IconButton, SectionTitle, inputClass } from '../components/ui'
import { useStore } from '../store/useStore'
import type { Bill, Friend } from '../types'

export default function People({ bill }: { bill: Bill }) {
  const friends = useStore((s) => s.friends)
  const meId = useStore((s) => s.meId)
  const addFriend = useStore((s) => s.addFriend)
  const renameFriend = useStore((s) => s.renameFriend)
  const removeFriend = useStore((s) => s.removeFriend)
  const updateBill = useStore((s) => s.updateBill)
  const toggleParticipant = useStore((s) => s.toggleParticipant)
  const setPayer = useStore((s) => s.setPayer)

  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [manage, setManage] = useState(false)

  const billIndex = new Map(bill.participants.map((p, i) => [p.id, i]))
  // Saved friends, plus anyone on this bill who was later removed from the saved list.
  const people: Friend[] = [...friends, ...bill.participants.filter((p) => !friends.some((f) => f.id === p.id))]

  const add = () => {
    const name = newName.trim()
    if (!name) return
    const friend = addFriend(name)
    if (!billIndex.has(friend.id)) toggleParticipant(bill.id, friend)
    setNewName('')
  }

  const saveEdit = (id: string) => {
    const name = editName.trim()
    if (name) renameFriend(id, name)
    setEditingId(null)
  }

  return (
    <div className="space-y-3">
      <Card>
        <SectionTitle>Bill details</SectionTitle>
        <div className="grid gap-3">
          <label className="block">
            <FieldLabel>Name</FieldLabel>
            <input
              className={inputClass}
              placeholder="e.g. Dinner @ Mamak"
              value={bill.title}
              onChange={(e) => updateBill(bill.id, { title: e.target.value })}
            />
          </label>
          <label className="block">
            <FieldLabel>Date</FieldLabel>
            <input
              type="date"
              className={`${inputClass} min-w-0`}
              value={bill.date}
              onChange={(e) => updateBill(bill.id, { date: e.target.value })}
            />
          </label>
        </div>
      </Card>

      <Card>
        <SectionTitle
          hint={`${bill.participants.length} selected · tick who came`}
          right={
            <button
              type="button"
              aria-pressed={manage}
              className={`min-h-11 rounded-xl px-4 text-sm font-bold transition-colors duration-150 ${
                manage ? 'bg-brand text-on-brand hover:bg-brand-press' : 'border border-line-strong bg-surface text-ink hover:bg-subtle'
              }`}
              onClick={() => {
                setManage((m) => !m)
                setEditingId(null)
              }}
            >
              {manage ? 'Done' : 'Edit names'}
            </button>
          }
        >
          Who's eating?
        </SectionTitle>

        <form
          className="mb-1 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            add()
          }}
        >
          <input
            aria-label="Friend's name"
            className={inputClass}
            placeholder="Add a friend's name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            enterKeyHint="done"
          />
          <button
            type="submit"
            aria-label="Add friend"
            disabled={!newName.trim()}
            className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand text-on-brand transition-[background-color,transform] duration-150 hover:bg-brand-press active:scale-95 disabled:bg-line disabled:text-muted disabled:active:scale-100"
          >
            <IconPlus className="size-5" />
          </button>
        </form>

        <ul className="-mx-1 divide-y divide-line">
          {people.map((f, listIndex) => {
            const checked = billIndex.has(f.id)
            const isPayer = bill.payerId === f.id
            const isMe = f.id === meId
            const saved = friends.some((x) => x.id === f.id)
            return (
              <li key={f.id} className="flex min-h-16 items-center gap-3 px-1 py-2">
                {!manage && (
                  <Checkbox checked={checked} label={`${f.name} is eating`} onChange={() => toggleParticipant(bill.id, f)} />
                )}
                <Avatar name={f.name} index={billIndex.get(f.id) ?? listIndex} muted={!checked} />

                {editingId === f.id ? (
                  <form
                    className="flex-1"
                    onSubmit={(e) => {
                      e.preventDefault()
                      saveEdit(f.id)
                    }}
                  >
                    <input
                      autoFocus
                      aria-label={`New name for ${f.name}`}
                      className={`${inputClass} h-11`}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={() => saveEdit(f.id)}
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    className="min-h-11 min-w-0 flex-1 text-left"
                    onClick={() => !manage && toggleParticipant(bill.id, f)}
                  >
                    <span className={`block truncate text-[15px] font-semibold ${checked ? 'text-ink' : 'text-muted'}`}>{f.name}</span>
                    {(isMe || isPayer) && (
                      <span className="text-xs text-muted">
                        {[isMe && 'You', isPayer && 'Paid the bill'].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </button>
                )}

                {manage && saved && editingId !== f.id && (
                  <div className="flex">
                    <IconButton
                      label={`Rename ${f.name}`}
                      onClick={() => {
                        setEditingId(f.id)
                        setEditName(f.name)
                      }}
                    >
                      <IconPencil className="size-[18px]" />
                    </IconButton>
                    {!isMe && (
                      <IconButton
                        label={`Remove ${f.name}`}
                        className="hover:bg-owed-soft hover:text-owed"
                        onClick={() => {
                          if (confirm(`Remove ${f.name} from your saved friends?`)) removeFriend(f.id)
                        }}
                      >
                        <IconTrash className="size-[18px]" />
                      </IconButton>
                    )}
                  </div>
                )}
                {manage && editingId === f.id && (
                  <IconButton label="Save name" className="bg-brand text-on-brand hover:bg-brand-press hover:text-on-brand" onClick={() => saveEdit(f.id)}>
                    <IconCheck className="size-[18px]" />
                  </IconButton>
                )}

                {!manage && checked && (
                  <button
                    type="button"
                    onClick={() => setPayer(bill.id, f.id)}
                    aria-pressed={isPayer}
                    aria-label={isPayer ? `${f.name} paid the bill` : `Set ${f.name} as the one who paid`}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-bold transition-colors duration-150 ${
                      isPayer
                        ? 'border border-brand-line bg-brand-soft text-brand-ink'
                        : 'text-muted hover:bg-subtle hover:text-ink'
                    }`}
                  >
                    <IconWallet className="size-4" />
                    {isPayer ? 'Payer' : 'Set payer'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </Card>

      <p className="px-3 text-center text-[13px] leading-5 text-muted">
        Names are saved on this phone. Tip: tap <span className="font-semibold text-ink-2">Edit names</span> to rename “Me”
        to your own name.
      </p>
    </div>
  )
}
