'use client'
import { useState } from 'react'
import { money, priceLine, type CartLine } from '@/lib/core'
import { Modal, picture, Stepper, type Item } from '@/components/ui'
export default function Customize({
  item,
  line,
  save,
  close,
}: {
  item: Item
  line?: CartLine
  save: (v: CartLine) => void
  close: () => void
}) {
  const [v, set] = useState<CartLine>(
    line ?? {
      id: item.id,
      notes: '',
      quantity: 1,
      choices: item.groups
        .filter((g) => g.required)
        .map((g) => g.options.find((o) => o.price === 0)?.id ?? g.options[0].id),
    },
  )
  const amount = priceLine(item, v).unitPrice * v.quantity
  return (
    <Modal title={item.name} close={close}>
      <img className="cover" src={picture(item.image)} alt={item.name} />
      <p>
        {item.description} · {item.minutes} min
      </p>
      {item.allergens && <small>Contains {item.allergens}</small>}
      {item.groups.map((g) => (
        <fieldset key={g.id}>
          <legend>
            {g.name} · {g.required ? 'Required' : 'Optional'}
          </legend>
          {g.options.map((o) => (
            <label key={o.id} className="choice">
              <input
                type={g.multiple ? 'checkbox' : 'radio'}
                name={g.id}
                checked={v.choices.includes(o.id)}
                onChange={(e) => {
                  const rest = v.choices.filter((c) =>
                    g.multiple ? c !== o.id : !g.options.some((x) => x.id === c),
                  )
                  set({ ...v, choices: e.target.checked ? [...rest, o.id] : rest })
                }}
              />
              {o.name}
              <small>{o.price ? '+' + money(o.price) : 'Included'}</small>
            </label>
          ))}
        </fieldset>
      ))}
      <label>
        Special instructions
        <input
          maxLength={350}
          value={v.notes}
          onChange={(e) => set({ ...v, notes: e.target.value })}
          placeholder="e.g. No onions"
        />
      </label>
      <div className="row between">
        <Stepper n={v.quantity} change={(quantity) => set({ ...v, quantity })} />
        <button onClick={() => save(v)}>
          {line ? 'Save changes' : 'Add to cart'} · {money(amount)}
        </button>
      </div>
    </Modal>
  )
}
