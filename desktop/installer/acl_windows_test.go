package main

import "testing"

func TestInstallingUserSIDIsAUserAccount(t *testing.T) {
	sid := installingUserSID()
	if sid == "" {
		t.Skip("whoami indisponível")
	}
	if validSID(sid) != sid {
		t.Fatalf("SID inválido: %q", sid)
	}
}

func TestValidSIDRejectsGroupsAndJunk(t *testing.T) {
	for _, bad := range []string{"S-1-5-32-545", "S-1-1-0", "", "S-1-5-21-1-2-3-500;rm", "*S-1-5-21-1-2-3-1001"} {
		if validSID(bad) != "" {
			t.Fatalf("aceitou %q", bad)
		}
	}
	if validSID("S-1-5-21-1004336348-1177238915-682003330-1001") == "" {
		t.Fatal("recusou SID de utilizador")
	}
}
