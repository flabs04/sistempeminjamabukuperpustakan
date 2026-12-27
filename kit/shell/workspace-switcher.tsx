"use client"

import { ChevronsUpDownIcon } from "lucide-react"
import { useState } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar"

import type { Workspace } from "./types"

function WorkspaceIdentity({ workspace }: { workspace: Workspace }) {
  const Logo = workspace.logo
  return (
    <>
      <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
        <Logo className="size-4" />
      </div>
      <div className="grid flex-1 text-start text-sm leading-tight">
        <span className="truncate font-medium">{workspace.name}</span>
        <span className="truncate text-xs text-muted-foreground">{workspace.description}</span>
      </div>
    </>
  )
}

/** The top of the sidebar: a plain header for a single workspace, a menu when there are several. */
export function WorkspaceSwitcher({ workspaces, labels }: { workspaces: Workspace[]; labels?: { group: string } }) {
  if (workspaces.length === 1) {
    return (
      // Sized like SidebarMenuButton "lg", so it lines up expanded and collapsed.
      <div className="flex h-12 w-full items-center gap-2 overflow-hidden p-2 transition-[width,height,padding] group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:p-0">
        <WorkspaceIdentity workspace={workspaces[0]} />
      </div>
    )
  }
  return <WorkspaceMenu workspaces={workspaces} labels={labels} />
}

function WorkspaceMenu({ workspaces, labels = { group: "Ruang kerja" } }: { workspaces: Workspace[]; labels?: { group: string } }) {
  const { isMobile } = useSidebar()
  const [active, setActive] = useState(workspaces[0])

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton size="lg" className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground" />
            }
          >
            <WorkspaceIdentity workspace={active} />
            <ChevronsUpDownIcon className="ms-auto" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="min-w-56" align="start" side={isMobile ? "bottom" : "right"} sideOffset={4}>
            <DropdownMenuGroup>
              <DropdownMenuLabel>{labels.group}</DropdownMenuLabel>
              {workspaces.map((workspace) => {
                const Icon = workspace.logo
                return (
                  <DropdownMenuItem key={workspace.id} onClick={() => setActive(workspace)} className="gap-2 p-2">
                    <div className="flex size-6 items-center justify-center rounded-md border">
                      <Icon className="size-4" />
                    </div>
                    {workspace.name}
                    {workspace.id === active.id && <DropdownMenuShortcut>Aktif</DropdownMenuShortcut>}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
