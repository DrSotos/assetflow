package com.assetflow.employee.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "employee_offboardings")
@Getter
@Setter
public class Offboarding {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id")
    private Employee employee;

    private LocalDate departureDate;
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private DepartureType departureType;
    @Column(length = 2000)
    private String departureNotes;
    private Instant createdAt;
    private Instant cutoffAt;
    private Instant cancelledAt;
    private Instant completedAt;
}
