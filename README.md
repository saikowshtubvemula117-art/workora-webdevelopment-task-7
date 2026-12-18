# Day Board in React

Day Board rebuilt in React with Vite: seven components, the state in one place, data down as props and changes back up, saved in the browser.

**Built for:** Workora Web Development, Task 7 (React Single-Page App)

**See it live:** PASTE YOUR LIVE ADDRESS HERE (after deploying)

![Day Board in React in a browser](screenshot.png)

## What it does

- Seven components: App, Header, TaskForm, FilterBar, TaskList, TaskItem and Summary
- The tasks and the filter kept as state in App with useState, and passed down as props
- A form whose box React controls, with a clear message for an empty task
- Tick off and delete tasks, filter them by All, Active and Done, and clear the done ones
- Tasks saved in localStorage by a useEffect, and read back once when the app starts
- Built with Vite, and deployed on Netlify or Vercel

## How the components fit together

```
App            keeps the tasks and the filter (useState), saves the tasks (useEffect)
  Header       the name of the board
  TaskForm     the box that adds a task; keeps its own words and message
  FilterBar    All, Active and Done
  TaskList     the tasks the filter lets through
    TaskItem   one task: tick it off or delete it
  Summary      how many are left, and Clear done
```

App is the only component that keeps the tasks and the filter as state (useState), because several components need them: TaskList and Summary show the tasks, while TaskForm, TaskItem and Summary change them. TaskForm keeps only its own state, the text in the box and the error message. App passes data down as props: `filter` and `onChange` to FilterBar, `tasks`, `filter`, `onToggle` and `onDelete` to TaskList (which hands `task`, `onToggle` and `onDelete` on to each TaskItem), and `tasks` and `onClearDone` to Summary. When you click a checkbox in TaskItem, it calls `onToggle(task.id)`, which is App's `handleToggle`; that calls `setTasks` with a new array, and React redraws the parts of the board that changed. The `useEffect` in App then saves the new tasks to localStorage.

## Running it locally

You need Node.js 20.19 or newer.

1. In this folder, run `npm install` once: it fetches React and Vite into node_modules.
2. Run `npm run dev` and open the address it prints (http://localhost:5173).
3. Run the checks: `node check.mjs`.
4. Build the site to publish: `npm run build` writes it to dist/, and `npm run preview` shows that build at http://localhost:4173.

## How I checked it

- `node check.mjs` runs the checks that came with the task.
- - In the browser I added, ticked off, deleted and filtered tasks, tried an empty task and one over 120 characters, cleared the done tasks, and refreshed the page to confirm the tasks were still there. I also tried `npm run build` and `npm run preview`.

## What this project taught me

Edit this in your own words. Example: Keeping state in one place and passing it down as props was new to me. The hardest part was understanding why `setTasks` takes a function and why the effect needs `[storage, tasks]`. Next I would add editing a task and load tasks from an API with useEffect.
