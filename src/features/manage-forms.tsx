'use client'
import { useState } from 'react'
import { Modal, picture, type Item } from '@/components/ui'
import type { workspace } from '@/server/management'
export type Workspace = Awaited<ReturnType<typeof workspace>>
export type Editor = {
  type: 'category' | 'dish' | 'table' | 'staff' | 'qr' | 'branch'
  id?: string
  categoryId?: string
}
export type Save = (action: string, body: object) => void
export function EditorDialog({
  editor: e,
  d,
  close,
  save,
  busy,
}: {
  editor: Editor
  d: Workspace
  close: () => void
  save: Save
  busy: boolean
}) {
  const cat = d.categories.find((c) => c.id === (e.categoryId ?? e.id)),
    dish = d.categories.flatMap((c) => c.items).find((i) => i.id === e.id),
    table = d.tables.find((t) => t.id === e.id),
    staff = d.staff.find((s) => s.id === e.id)
  const [image, pick] = useState(dish?.image ?? 0)
  const [groups, setGroups] = useState<
    { name: string; multiple: boolean; required: boolean; options: { name: string; price: number }[] }[]
  >(dish?.groups ?? [])
  const qr = '/api/manage/qr?branch=' + d.branch.id + '&id=' + e.id
  if (e.type === 'qr' && table)
    return (
      <Modal title={table.name} close={close}>
        <div className="tent">
          <h2>{d.branch.restaurant.name}</h2>
          <p>Scan to order · {table.name}</p>
          <img src={qr} alt={'QR code for ' + table.name} />
          <b>{d.branch.name}</b>
        </div>
        <a href={d.base + '/dine/' + table.token} target="_blank" rel="noreferrer">
          Open customer menu
        </a>
        <div className="row no-print">
          <a className="btn" href={qr} download={table.name + '.png'}>
            Download PNG
          </a>
          <button className="soft" onClick={() => print()}>
            Print table tent
          </button>
        </div>
      </Modal>
    )
  function submit(f: FormData) {
    const raw = Object.fromEntries(f),
      s = (k: string) => String(f.get(k) || ''),
      bool = (k: string) => f.has(k)
    const body =
      e.type === 'dish'
        ? {
            ...raw,
            groups,
            image,
            price: Math.round(Number(raw.price) * 100),
            minutes: Number(raw.minutes),
            spice: Number(raw.spice),
            available: bool('available'),
            featured: bool('featured'),
            veg: bool('veg'),
          }
        : e.type === 'table'
          ? { name: s('name'), capacity: Number(raw.capacity), active: bool('active') }
          : e.type === 'staff'
            ? { ...raw, active: bool('active'), password: s('password') || undefined }
            : raw
    save(e.type, { ...body, id: e.id })
  }
  return (
    <Modal title={(e.id ? 'Edit ' : 'New ') + e.type} close={close}>
      <form
        className="stack"
        onSubmit={(ev) => {
          ev.preventDefault()
          submit(new FormData(ev.currentTarget))
        }}
      >
        <label>
          Name
          <input
            name="name"
            required
            maxLength={90}
            defaultValue={
              dish?.name ?? table?.name ?? staff?.user.name ?? (e.type === 'category' ? cat?.name : '')
            }
          />
        </label>
        {e.type === 'table' && (
          <>
            <label>
              Seats
              <input
                type="number"
                required
                min={1}
                max={100}
                name="capacity"
                defaultValue={table?.capacity ?? 4}
              />
            </label>
            <Toggle label="Active" name="active" value={table?.active ?? true} />
          </>
        )}
        {e.type === 'staff' && (
          <>
            <label>
              Email
              <input name="email" type="email" defaultValue={staff?.user.email} required />
            </label>
            <label>
              Role
              <select name="role" defaultValue={staff?.role}>
                {['WAITER', 'KITCHEN', 'MANAGER'].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label>
              Branch
              <select name="branchId" defaultValue={staff?.branchId ?? d.branch.id}>
                {d.branches.map((b) => (
                  <option value={b.id} key={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Temporary password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                required={!staff}
                placeholder={staff ? 'Leave blank to keep existing' : 'At least 12 characters'}
              />
            </label>
            <Toggle label="Active" name="active" value={staff?.active ?? true} />
          </>
        )}
        {e.type === 'dish' && (
          <>
            <label>
              Category
              <select required name="categoryId" defaultValue={dish?.categoryId ?? e.categoryId}>
                {d.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Description
              <textarea name="description" defaultValue={dish?.description} />
            </label>
            <div className="row">
              <label>
                Price in PKR
                <input
                  name="price"
                  type="number"
                  step=".01"
                  min="1"
                  required
                  defaultValue={dish ? dish.price / 100 : undefined}
                />
              </label>
              <label>
                Prep minutes
                <input
                  name="minutes"
                  type="number"
                  min={1}
                  max={240}
                  defaultValue={dish?.minutes ?? 15}
                  required
                />
              </label>
            </div>
            <div className="picker">
              {Array.from({ length: 9 }, (_, i) => (
                <button
                  type="button"
                  key={i}
                  aria-label={'Photo ' + (i + 1)}
                  aria-pressed={i === image}
                  onClick={() => pick(i)}
                >
                  <img src={picture(i)} alt="" />
                </button>
              ))}
            </div>
            <label>
              Allergens
              <input name="allergens" defaultValue={dish?.allergens} />
            </label>
            <label>
              Spice level
              <input type="number" name="spice" min="0" max="3" defaultValue={dish?.spice ?? 0} />
            </label>
            <div className="row wraprow">
              <Toggle name="veg" label="Vegetarian" value={dish?.veg} />
              <Toggle name="available" label="Available" value={dish?.available ?? true} />
              <Toggle name="featured" label="Featured" value={dish?.featured} />
            </div>
            <h3>Customization</h3>
            {groups.map((g, n) => {
              const change = (v: Partial<typeof g>) =>
                setGroups(groups.map((x, j) => (j === n ? { ...x, ...v } : x)))
              return (
                <fieldset className="box stack" key={n}>
                  <input
                    aria-label="Group"
                    required
                    value={g.name}
                    onChange={(e) => change({ name: e.target.value })}
                  />
                  <div className="row">
                    <label className="choice">
                      <input
                        type="checkbox"
                        checked={g.required}
                        onChange={(e) => change({ required: e.target.checked })}
                      />
                      Required
                    </label>
                    <label className="choice">
                      <input
                        type="checkbox"
                        checked={g.multiple}
                        onChange={(e) => change({ multiple: e.target.checked })}
                      />
                      Multiple
                    </label>
                  </div>
                  {g.options.map((o, j) => (
                    <div key={j} className="row">
                      <input
                        aria-label="Option"
                        value={o.name}
                        required
                        onChange={(e) =>
                          change({
                            options: g.options.map((v, k) =>
                              k === j ? { ...v, name: e.target.value } : v,
                            ),
                          })
                        }
                      />
                      <input
                        aria-label="Option price in PKR"
                        type="number"
                        min="0"
                        value={o.price / 100}
                        onChange={(e) =>
                          change({
                            options: g.options.map((v, k) =>
                              k === j ? { ...v, price: Math.round(Number(e.target.value) * 100) } : v,
                            ),
                          })
                        }
                      />
                      <button
                        type="button"
                        className="soft"
                        onClick={() => change({ options: g.options.filter((_, k) => k !== j) })}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <div className="row">
                    <button
                      type="button"
                      className="text"
                      onClick={() => change({ options: [...g.options, { name: '', price: 0 }] })}
                    >
                      Add option
                    </button>
                    <button
                      type="button"
                      className="text"
                      onClick={() => setGroups(groups.filter((_, k) => k !== n))}
                    >
                      Delete group
                    </button>
                  </div>
                </fieldset>
              )
            })}
            <button
              type="button"
              className="soft"
              onClick={() =>
                setGroups([
                  ...groups,
                  { name: '', multiple: false, required: false, options: [{ name: '', price: 0 }] },
                ])
              }
            >
              Add modifier group
            </button>
          </>
        )}
        <button disabled={busy}>Save {e.type}</button>
      </form>
    </Modal>
  )
}
function Toggle({ name, label, value }: { name: string; label: string; value?: boolean }) {
  return (
    <label className="choice">
      <input name={name} type="checkbox" defaultChecked={value} />
      {label}
    </label>
  )
}
export function MenuRow({ item, edit, save }: { item: Item; edit: () => void; save: Save }) {
  return (
    <div className="row between wraprow menurow">
      <div className="row">
        <img src={picture(item.image)} alt="" />
        <div>
          <b>{item.name}</b>
          <small>
            PKR {item.price / 100} · {item.minutes} min · {item.available ? 'Available' : 'Hidden'}
          </small>
        </div>
      </div>
      <div className="row">
        <button className="soft" onClick={edit}>
          Edit
        </button>
        <button
          className="text"
          onClick={() => {
            if (confirm('Archive ' + item.name + '?')) save('archive', { id: item.id })
          }}
        >
          Archive
        </button>
      </div>
    </div>
  )
}
