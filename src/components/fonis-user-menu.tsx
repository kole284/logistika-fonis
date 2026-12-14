"use client";

import { LogOutIcon } from "lucide-react";
import { signOut } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/user-avatar";

/** Account menu: who is signed in, their logistika role, sign out. */
export function FonisUserMenu({ email, roleLabel }: { email: string; roleLabel: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            aria-label={email}
            title={email}
            className="h-10 gap-2 rounded-full px-1.5 hover:bg-white/10 sm:pr-3"
          />
        }
      >
        <UserAvatar email={email} />
        <span className="hidden max-w-48 truncate text-sm font-light sm:block">{email}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs">{email}</DropdownMenuLabel>
          <DropdownMenuLabel className="text-xs font-normal text-fonis-accent">{roleLabel}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => signOut()}>
          <LogOutIcon />
          Odjavi se
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
