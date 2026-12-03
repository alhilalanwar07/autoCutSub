<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RegistrationToggleTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_routes_return_403_when_disabled(): void
    {
        config(['autocutsub.allow_registration' => false]);

        $this->get('/register')->assertForbidden();

        $this->post('/register', [
            'name' => 'Blocked User',
            'email' => 'blocked@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
        ])->assertForbidden();

        $this->assertDatabaseMissing('users', ['email' => 'blocked@example.com']);
    }

    public function test_registration_routes_work_when_enabled(): void
    {
        config(['autocutsub.allow_registration' => true]);

        $this->get('/register')->assertOk();

        $response = $this->post('/register', [
            'name' => 'Allowed User',
            'email' => 'allowed@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));
        $this->assertDatabaseHas('users', ['email' => 'allowed@example.com']);
    }
}
